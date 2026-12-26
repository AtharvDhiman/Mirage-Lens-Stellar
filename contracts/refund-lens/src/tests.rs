extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{
        storage::{Instance as _, Persistent as _},
        Address as _, AuthorizedFunction, AuthorizedInvocation, EnvTestConfig, Events as _,
        Ledger as _, MockAuthInvoke,
    },
    xdr::{self as x},
    Event as _, IntoVal, TryIntoVal,
};
use std::rc::Rc;

const UNIT: i128 = 10_000_000;
const PRICE: i128 = 100 * UNIT;
const CAP: i128 = 40 * UNIT;
const FIRST: i128 = 25 * UNIT;
const LAST: i128 = 15 * UNIT;

fn put(env: &Env, key: x::LedgerKey, data: x::LedgerEntryData) {
    env.host()
        .add_ledger_entry(
            &Rc::new(key),
            &Rc::new(x::LedgerEntry {
                data,
                ..Default::default()
            }),
            None,
        )
        .unwrap();
}

fn account(env: &Env, id: x::AccountId, balance: i64) -> Address {
    put(
        env,
        x::LedgerKey::Account(x::LedgerKeyAccount {
            account_id: id.clone(),
        }),
        x::LedgerEntryData::Account(x::AccountEntry {
            account_id: id.clone(),
            balance,
            thresholds: x::Thresholds([1; 4]),
            ..Default::default()
        }),
    );
    x::ScAddress::Account(id).try_into_val(env).unwrap()
}

fn usdc(env: &Env) -> x::AlphaNum4 {
    x::AlphaNum4 {
        asset_code: x::AssetCode4(*b"USDC"),
        issuer: (&Address::from_str(env, ISSUER)).try_into().unwrap(),
    }
}

fn line(env: &Env, who: &Address, balance: i64, limit: i64, flags: u32) {
    let asset = x::TrustLineAsset::CreditAlphanum4(usdc(env));
    let id: x::AccountId = who.try_into().unwrap();
    put(
        env,
        x::LedgerKey::Trustline(x::LedgerKeyTrustLine {
            account_id: id.clone(),
            asset: asset.clone(),
        }),
        x::LedgerEntryData::Trustline(x::TrustLineEntry {
            account_id: id,
            asset,
            balance,
            limit,
            flags,
            ..Default::default()
        }),
    );
}

struct Case {
    env: Env,
    contract: Address,
    buyer: Address,
    merchant: Address,
    asset: Address,
}

impl Case {
    fn new(credit: bool, compiled: bool) -> Self {
        let env = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        let network = env
            .crypto()
            .sha256(&Bytes::from_slice(&env, TESTNET))
            .to_bytes()
            .to_array();
        env.ledger().set_network_id(network);
        env.ledger().set_sequence_number(100);
        env.ledger().set_base_reserve(5_000_000);
        env.ledger().set_max_entry_ttl(2 * EXTEND_TO);
        let id = |n| x::AccountId(x::PublicKey::PublicKeyTypeEd25519(x::Uint256([n; 32])));
        let buyer = account(&env, id(1), 2 * PRICE as i64);
        let merchant = account(&env, id(2), 20 * UNIT as i64);
        let classic = if credit {
            account(&env, usdc(&env).issuer, 20 * UNIT as i64);
            line(&env, &buyer, 2 * PRICE as i64, i64::MAX, 1);
            line(&env, &merchant, 20 * UNIT as i64, i64::MAX, 1);
            x::Asset::CreditAlphanum4(usdc(&env))
        } else {
            x::Asset::Native
        };
        let create = x::HostFunction::CreateContract(x::CreateContractArgs {
            contract_id_preimage: x::ContractIdPreimage::Asset(classic),
            executable: x::ContractExecutable::StellarAsset,
        });
        let asset: Address = env
            .host()
            .invoke_function(create)
            .unwrap()
            .try_into_val(&env)
            .unwrap();
        assert_eq!(
            asset,
            Address::from_str(&env, if credit { USDC } else { XLM })
        );
        let contract = if compiled {
            let wasm = std::fs::read("../../target/wasm32v1-none/release/refund_lens.wasm")
                .expect("Build release Wasm first, or run npm run test:contracts");
            env.register(wasm.as_slice(), ())
        } else {
            env.register(RefundLens, ())
        };
        env.mock_all_auths();
        Self {
            env,
            contract,
            buyer,
            merchant,
            asset,
        }
    }

    fn native() -> Self {
        Self::new(false, false)
    }
    fn key(&self, n: u8) -> BytesN<32> {
        BytesN::from_array(&self.env, &[n; 32])
    }
    fn client(&self) -> RefundLensClient<'_> {
        RefundLensClient::new(&self.env, &self.contract)
    }
    fn buy(&self, n: u8) -> BytesN<32> {
        self.client().buy(
            &self.buyer,
            &self.merchant,
            &self.key(n),
            &self.asset,
            &PRICE,
        )
    }
    fn approved(&self) -> BytesN<32> {
        let id = self.buy(1);
        self.client().approve_refund(&id, &CAP);
        id
    }
    fn balances(&self) -> (i128, i128) {
        let token = TokenClient::new(&self.env, &self.asset);
        (token.balance(&self.buyer), token.balance(&self.merchant))
    }
    fn verify_auth(
        &self,
        who: &Address,
        recipient: &Address,
        action: &str,
        args: soroban_sdk::Vec<soroban_sdk::Val>,
        amount: i128,
    ) {
        let e = &self.env;
        assert_eq!(
            e.auths(),
            [(
                who.clone(),
                AuthorizedInvocation {
                    function: AuthorizedFunction::Contract((
                        self.contract.clone(),
                        soroban_sdk::Symbol::new(e, action),
                        args
                    )),
                    sub_invocations: [AuthorizedInvocation {
                        function: AuthorizedFunction::Contract((
                            self.asset.clone(),
                            symbol_short!("transfer"),
                            (who, recipient, amount).into_val(e)
                        )),
                        sub_invocations: [].into()
                    }]
                    .into()
                }
            )]
        );
    }

    // Supply source-account credentials to the enforcing host. No recording
    // authorization is active when these entries are consumed.
    fn authorize(
        &self,
        who: &Address,
        function: &str,
        args: soroban_sdk::Vec<soroban_sdk::Val>,
        children: &[MockAuthInvoke],
    ) {
        self.env
            .host()
            .set_source_account(who.try_into().unwrap())
            .unwrap();
        self.env.set_auths(&[x::SorobanAuthorizationEntry {
            credentials: x::SorobanCredentials::SourceAccount,
            root_invocation: MockAuthInvoke {
                contract: &self.contract,
                fn_name: function,
                args,
                sub_invokes: children,
            }
            .into(),
        }]);
    }

    fn exercise(&self) {
        let c = self.client();
        let e = &self.env;
        let buyer = &self.buyer;
        let merchant = &self.merchant;
        let asset = &self.asset;
        let id = self.buy(1);
        // SDK 17.5.0 ScVal.scvVec with Ed25519 payloads [1; 32], [2; 32]
        // and nonce [1; 32]. Catch a changed domain, order or encoding.
        assert_eq!(
            id.to_array(),
            [
                81, 36, 128, 5, 148, 205, 234, 174, 242, 159, 127, 154, 231, 3, 92, 8, 39, 163, 14,
                67, 89, 43, 85, 115, 20, 87, 233, 57, 162, 34, 10, 179
            ]
        );
        self.verify_auth(
            buyer,
            merchant,
            "buy",
            (buyer, merchant, self.key(1), asset, PRICE).into_val(e),
            PRICE,
        );
        assert_eq!(
            e.events().all().filter_by_contract(&self.contract),
            [Purchase {
                order: id.clone(),
                buyer: buyer.clone(),
                merchant: merchant.clone(),
                asset: asset.clone(),
                amount: PRICE,
                approved: 0,
                paid: 0,
                part: empty(e)
            }
            .to_xdr(e, &self.contract)]
        );
        assert_eq!(self.balances(), (100 * UNIT, 120 * UNIT));
        e.ledger().set_sequence_number(101);
        c.approve_refund(&id, &CAP);
        assert_eq!(
            e.auths(),
            [(
                merchant.clone(),
                AuthorizedInvocation {
                    function: AuthorizedFunction::Contract((
                        self.contract.clone(),
                        soroban_sdk::Symbol::new(e, "approve_refund"),
                        (&id, CAP).into_val(e)
                    )),
                    sub_invocations: [].into()
                }
            )]
        );
        assert_eq!(
            e.events().all().filter_by_contract(&self.contract),
            [Approval {
                order: id.clone(),
                buyer: buyer.clone(),
                merchant: merchant.clone(),
                asset: asset.clone(),
                amount: CAP,
                approved: CAP,
                paid: 0,
                part: empty(e)
            }
            .to_xdr(e, &self.contract)]
        );
        assert_eq!(self.balances(), (100 * UNIT, 120 * UNIT));
        assert_eq!(c.get_order(&id).paid, 0);
        e.ledger().set_sequence_number(102);
        c.pay_part(&id, &self.key(2), &FIRST);
        self.verify_auth(
            merchant,
            buyer,
            "pay_part",
            (&id, self.key(2), FIRST).into_val(e),
            FIRST,
        );
        assert_eq!(
            e.events().all().filter_by_contract(&self.contract),
            [Refund {
                order: id.clone(),
                buyer: buyer.clone(),
                merchant: merchant.clone(),
                asset: asset.clone(),
                amount: FIRST,
                approved: CAP,
                paid: FIRST,
                part: self.key(2)
            }
            .to_xdr(e, &self.contract)]
        );
        assert_eq!(e.events().all().filter_by_contract(asset).events().len(), 1);
        assert_eq!(self.balances(), (125 * UNIT, 95 * UNIT));
        assert_eq!(
            c.get_installment(&id, &0),
            Installment {
                id: self.key(2),
                amount: FIRST,
                paid: FIRST,
                ledger: 102
            }
        );
        assert_eq!(c.get_order(&id).paid, FIRST);
        e.ledger().set_sequence_number(103);
        c.pay_part(&id, &self.key(3), &LAST);
        assert_eq!(self.balances(), (140 * UNIT, 80 * UNIT));
        assert_eq!(
            c.get_installment(&id, &1),
            Installment {
                id: self.key(3),
                amount: LAST,
                paid: CAP,
                ledger: 103
            }
        );
        assert_eq!(
            c.get_order(&id),
            Order {
                buyer: buyer.clone(),
                merchant: merchant.clone(),
                asset: asset.clone(),
                amount: PRICE,
                approved: CAP,
                paid: CAP,
                count: 2,
                ledger: 100,
                approval_ledger: 101
            }
        );
        assert_eq!(
            c.try_pay_part(&id, &self.key(4), &1),
            Err(Ok(Error::Complete))
        );
    }
}

#[test]
fn native_balances_receipts_events_and_nested_auth() {
    Case::native().exercise();
}
#[test]
fn synthetic_usdc_host_sac() {
    Case::new(true, false).exercise();
}
#[test]
fn compiled_wasm_native_and_credit() {
    Case::new(false, true).exercise();
    Case::new(true, true).exercise();
}

#[test]
fn enforcing_host_rejects_missing_wrong_and_incomplete_authorization() {
    let t = Case::native();
    let e = &t.env;
    let c = t.client();
    let args = (&t.buyer, &t.merchant, t.key(1), &t.asset, PRICE).into_val(e);
    let try_buy = || c.try_buy(&t.buyer, &t.merchant, &t.key(1), &t.asset, &PRICE);
    e.set_auths(&[]);
    assert!(try_buy().is_err());
    t.authorize(&t.buyer, "buy", args, &[]);
    assert!(try_buy().is_err(), "separate nested authorization required");
    assert_eq!(t.balances(), (200 * UNIT, 20 * UNIT));
    let child = MockAuthInvoke {
        contract: &t.asset,
        fn_name: "transfer",
        args: (&t.buyer, &t.merchant, PRICE).into_val(e),
        sub_invokes: &[],
    };
    t.authorize(
        &t.buyer,
        "buy",
        (&t.buyer, &t.merchant, t.key(1), &t.asset, PRICE).into_val(e),
        &[child],
    );
    let id = try_buy().unwrap().unwrap();
    t.authorize(&t.buyer, "approve_refund", (&id, CAP).into_val(e), &[]);
    assert!(c.try_approve_refund(&id, &CAP).is_err());
    assert_eq!(c.get_order(&id).approved, 0);
    t.authorize(&t.merchant, "approve_refund", (&id, CAP).into_val(e), &[]);
    c.approve_refund(&id, &CAP);
    t.authorize(
        &t.buyer,
        "pay_part",
        (&id, t.key(2), FIRST).into_val(e),
        &[],
    );
    assert!(c.try_pay_part(&id, &t.key(2), &FIRST).is_err());
    t.authorize(
        &t.merchant,
        "pay_part",
        (&id, t.key(2), FIRST).into_val(e),
        &[],
    );
    assert!(c.try_pay_part(&id, &t.key(2), &FIRST).is_err());
    assert_eq!(c.get_order(&id).paid, 0);
    let child = MockAuthInvoke {
        contract: &t.asset,
        fn_name: "transfer",
        args: (&t.merchant, &t.buyer, FIRST).into_val(e),
        sub_invokes: &[],
    };
    t.authorize(
        &t.merchant,
        "pay_part",
        (&id, t.key(2), FIRST).into_val(e),
        &[child],
    );
    c.pay_part(&id, &t.key(2), &FIRST);
    assert_eq!(c.get_order(&id).paid, FIRST);
}

#[test]
fn replay_protection_stale_competitors_and_immutable_approval() {
    let t = Case::native();
    let c = t.client();
    let id = t.buy(1);
    assert_eq!(
        c.try_buy(&t.buyer, &t.merchant, &t.key(1), &t.asset, &1),
        Err(Ok(Error::DuplicateOrder))
    );
    assert_eq!(
        c.try_pay_part(&id, &t.key(1), &1),
        Err(Ok(Error::NoApproval))
    );
    c.approve_refund(&id, &CAP);
    c.pay_part(&id, &t.key(1), &FIRST);
    let before = c.get_order(&id);
    assert_eq!(
        c.try_pay_part(&id, &t.key(1), &LAST),
        Err(Ok(Error::DuplicatePart))
    );
    assert_eq!(
        c.try_pay_part(&id, &t.key(2), &FIRST),
        Err(Ok(Error::Overpay))
    );
    assert_eq!(
        c.try_approve_refund(&id, &PRICE),
        Err(Ok(Error::AlreadyApproved))
    );
    assert_eq!(c.get_order(&id), before);
    let second = t.buy(2);
    assert_ne!(second, id);
    c.approve_refund(&second, &CAP);
    c.pay_part(&second, &t.key(1), &FIRST);
    assert_eq!(c.get_order(&second).paid, FIRST);
    assert_eq!(c.get_order(&id), before);
}

#[test]
fn allowlist_network_accounts_and_issuer() {
    let t = Case::native();
    let c = t.client();
    let fake = Address::generate(&t.env);
    let issuer = Address::from_str(&t.env, ISSUER);
    for party in [&fake, &issuer, &t.buyer] {
        assert_eq!(
            c.try_buy(&t.buyer, party, &t.key(1), &t.asset, &1),
            Err(Ok(Error::BadParty))
        );
    }
    for party in [&fake, &issuer, &t.merchant] {
        assert_eq!(
            c.try_buy(party, &t.merchant, &t.key(1), &t.asset, &1),
            Err(Ok(Error::BadParty))
        );
    }
    assert_eq!(
        c.try_buy(&t.buyer, &t.merchant, &t.key(1), &fake, &1),
        Err(Ok(Error::BadAsset))
    );
    t.env.ledger().set_network_id([0; 32]);
    assert_eq!(
        c.try_buy(&t.buyer, &t.merchant, &t.key(1), &t.asset, &1),
        Err(Ok(Error::WrongNetwork))
    );
}

#[test]
fn invalid_amounts_identifiers_and_classic_limit() {
    let t = Case::native();
    let c = t.client();
    let invalid = [i128::MIN, -1, 0, i64::MAX as i128 + 1, i128::MAX];
    assert_eq!(validate(i64::MAX as i128), Ok(()));
    for value in invalid {
        assert_eq!(
            c.try_buy(&t.buyer, &t.merchant, &t.key(1), &t.asset, &value),
            Err(Ok(Error::BadAmount))
        );
    }
    assert_eq!(
        c.try_buy(&t.buyer, &t.merchant, &t.key(0), &t.asset, &1),
        Err(Ok(Error::EmptyId))
    );
    let id = t.buy(1);
    for value in invalid.into_iter().chain([PRICE + 1]) {
        assert_eq!(c.try_approve_refund(&id, &value), Err(Ok(Error::BadAmount)));
    }
    c.approve_refund(&id, &CAP);
    for value in invalid {
        assert_eq!(
            c.try_pay_part(&id, &t.key(1), &value),
            Err(Ok(Error::BadAmount))
        );
    }
    assert_eq!(c.try_pay_part(&id, &t.key(0), &1), Err(Ok(Error::EmptyId)));
    c.pay_part(&id, &t.key(1), &1);
    assert_eq!(
        c.try_pay_part(&id, &t.key(2), &(i64::MAX as i128)),
        Err(Ok(Error::Overpay))
    );
    assert_eq!(c.get_order(&id).paid, 1);
}

#[test]
fn reserve_last_slot_to_settle() {
    let t = Case::native();
    let c = t.client();
    let id = t.approved();
    for n in 1..MAX_PARTS {
        c.pay_part(&id, &t.key(n as u8), &1);
    }
    let last = t.key(MAX_PARTS as u8);
    assert_eq!(
        c.try_pay_part(&id, &last, &1),
        Err(Ok(Error::LastMustClose))
    );
    c.pay_part(&id, &last, &(CAP - (MAX_PARTS - 1) as i128));
    assert_eq!(c.get_order(&id).paid, CAP);
    assert_eq!(c.get_order(&id).count, MAX_PARTS);
}

#[test]
fn insufficient_funds_then_retry_same_id_after_replenishment() {
    let t = Case::native();
    let c = t.client();
    assert!(c
        .try_buy(&t.buyer, &t.merchant, &t.key(1), &t.asset, &(3 * PRICE))
        .is_err());
    let id = t.approved();
    let token = TokenClient::new(&t.env, &t.asset);
    token.transfer(&t.merchant, &t.buyer, &PRICE);
    let before = t.balances();
    assert!(c.try_pay_part(&id, &t.key(3), &FIRST).is_err());
    assert_eq!(t.balances(), before);
    assert_eq!(c.get_order(&id).paid, 0);
    assert_eq!(c.try_get_installment(&id, &0), Err(Ok(Error::MissingPart)));
    token.transfer(&t.buyer, &t.merchant, &PRICE);
    c.pay_part(&id, &t.key(3), &FIRST);
    assert_eq!(c.get_order(&id).paid, FIRST);
}

#[test]
fn unauthorized_or_full_customer_trustline_rolls_back() {
    let t = Case::new(true, false);
    let c = t.client();
    let id = t.approved();
    for (flags, limit) in [(0, i64::MAX), (1, PRICE as i64)] {
        line(&t.env, &t.buyer, PRICE as i64, limit, flags);
        assert!(c.try_pay_part(&id, &t.key(1), &FIRST).is_err());
        assert_eq!(c.get_order(&id).count, 0);
        assert_eq!(c.get_order(&id).paid, 0);
        assert_eq!(
            TokenClient::new(&t.env, &t.asset).balance(&t.merchant),
            120 * UNIT
        );
    }
    line(&t.env, &t.buyer, PRICE as i64, i64::MAX, 1);
    c.pay_part(&id, &t.key(1), &FIRST);
    assert_eq!(c.get_order(&id).paid, FIRST);
}

#[test]
fn maintenance_extends_every_record_without_reopening_spending() {
    let t = Case::native();
    let c = t.client();
    let id = t.approved();
    c.pay_part(&id, &t.key(1), &FIRST);
    let ttls = || {
        t.env.as_contract(&t.contract, || {
            let p = t.env.storage().persistent();
            [
                p.get_ttl(&Key::Order(id.clone())),
                p.get_ttl(&Key::Part(id.clone(), 0)),
                p.get_ttl(&Key::Used(id.clone(), t.key(1))),
                t.env.storage().instance().get_ttl(),
            ]
        })
    };
    assert_eq!(ttls(), [EXTEND_TO; 4]);
    t.env.ledger().set_sequence_number(100 + EXTEND_TO - 100);
    assert_eq!(ttls(), [100; 4]);
    c.maintain(&id, &0);
    assert_eq!(ttls(), [EXTEND_TO; 4]);
    assert_eq!(
        c.try_pay_part(&id, &t.key(1), &FIRST),
        Err(Ok(Error::DuplicatePart))
    );
    assert_eq!(c.get_order(&id).paid, FIRST);
    assert_eq!(c.try_maintain(&id, &1), Err(Ok(Error::MissingPart)));
}

#[test]
fn reset_is_unknown_not_a_fresh_balance() {
    let t = Case::native();
    let id = t.approved();
    let reset = Case::native();
    // Only the public bytes survive a reset. Host object handles belong to one Env.
    let id = BytesN::from_array(&reset.env, &id.to_array());
    assert_eq!(
        reset.client().try_get_order(&id),
        Err(Ok(Error::MissingOrder))
    );
    assert_eq!(
        reset.client().try_pay_part(&id, &reset.key(1), &1),
        Err(Ok(Error::MissingOrder))
    );
}

#[test]
fn archive_restore_keeps_the_counter_and_both_replay_guards() {
    // The host in footprint-recording mode restores expired persistent entries
    // on access. Advance past the order, installment and guard lifetimes.
    let t = Case::new(false, true);
    let c = t.client();
    let id = t.approved();
    c.pay_part(&id, &t.key(8), &FIRST);
    t.env.ledger().set_sequence_number(101 + EXTEND_TO);
    assert_eq!(c.get_order(&id).paid, FIRST);
    assert_eq!(c.get_installment(&id, &0).paid, FIRST);
    assert_eq!(
        c.try_buy(&t.buyer, &t.merchant, &t.key(1), &t.asset, &1),
        Err(Ok(Error::DuplicateOrder))
    );
    assert_eq!(
        c.try_pay_part(&id, &t.key(8), &LAST),
        Err(Ok(Error::DuplicatePart))
    );
    c.maintain(&id, &0);
    c.pay_part(&id, &t.key(9), &LAST);
    assert_eq!(c.get_order(&id).paid, CAP);
}

// This module stays inside tests.rs so the isolated Windows build copies it
// with the rest of the contract tests. No external accounts or RPC calls.
mod scale {
    use super::*;

    const MERCHANTS: usize = 8;

    fn funded(t: &Case, tag: u8, credit: bool) -> Address {
        let id = x::AccountId(x::PublicKey::PublicKeyTypeEd25519(x::Uint256([tag; 32])));
        let who = account(&t.env, id, (10 * PRICE) as i64);
        if credit {
            line(&t.env, &who, (10 * PRICE) as i64, i64::MAX, 1);
        }
        who
    }

    // Each buyer buys from every merchant with the same nonce. The order key
    // must distinguish both parties. Their installment IDs also deliberately overlap.
    fn cohort(credit: bool, buyers: usize) {
        let t = Case::new(credit, true);
        let e = &t.env;
        let c = t.client();
        let token = TokenClient::new(e, &t.asset);
        let parties: std::vec::Vec<_> = (0..buyers + MERCHANTS)
            .map(|n| funded(&t, 10 + n as u8, credit))
            .collect();
        let mut expected = std::vec![10 * PRICE; buyers + MERCHANTS];
        let nonce = t.key(if credit { 2 } else { 1 });
        let transfer = |from: &Address, to: &Address, value: i128| MockAuthInvoke {
            contract: &t.asset,
            fn_name: "transfer",
            args: (from, to, value).into_val(e),
            sub_invokes: &[],
        };
        let mut orders = std::vec::Vec::new();
        let mut ids = std::collections::BTreeSet::new();
        let check = |balances: &[i128]| {
            for (p, want) in parties.iter().zip(balances) {
                assert_eq!(token.balance(p), *want);
            }
            assert_eq!(
                balances.iter().sum::<i128>(),
                (buyers + MERCHANTS) as i128 * 10 * PRICE
            );
        };
        // Reset to normal host limits between cases. The ledger remains intact.
        for b in 0..buyers {
            for m in buyers..buyers + MERCHANTS {
                e.cost_estimate().budget().reset_default();
                let buyer = &parties[b];
                let shop = &parties[m];
                let amount = PRICE + orders.len() as i128;
                let args = || (buyer, shop, &nonce, &t.asset, amount).into_val(e);
                let authorize =
                    || t.authorize(buyer, "buy", args(), &[transfer(buyer, shop, amount)]);
                authorize();
                let id = c.buy(buyer, shop, &nonce, &t.asset, &amount);
                assert!(ids.insert(id.to_array()));
                expected[b] -= amount;
                expected[m] += amount;
                authorize();
                assert_eq!(
                    c.try_buy(buyer, shop, &nonce, &t.asset, &amount),
                    Err(Ok(Error::DuplicateOrder))
                );
                let cap = if (b + m) % 2 == 0 {
                    amount
                } else {
                    amount * 2 / 5
                };
                orders.push((id, b, m, amount, cap));
            }
        }
        assert_eq!(ids.len(), buyers * MERCHANTS);
        check(&expected);

        e.ledger().set_sequence_number(101);
        for (id, _, m, _, cap) in orders.iter().rev() {
            e.cost_estimate().budget().reset_default();
            let other = buyers + (*m - buyers + 1) % MERCHANTS;
            let authorize = |idx: usize| {
                t.authorize(&parties[idx], "approve_refund", (id, *cap).into_val(e), &[])
            };
            authorize(other);
            assert!(matches!(c.try_approve_refund(id, cap), Err(Err(_))));
            assert_eq!(c.get_order(id).approved, 0);
            authorize(*m);
            c.approve_refund(id, cap);
            authorize(*m);
            assert_eq!(
                c.try_approve_refund(id, cap),
                Err(Ok(Error::AlreadyApproved))
            );
        }
        check(&expected);
        // Finish every first installment before closing any order.
        for phase in 0..2u32 {
            let ledger = 102 + phase;
            e.ledger().set_sequence_number(ledger);
            for (id, b, m, amount, cap) in &orders {
                e.cost_estimate().budget().reset_default();
                let buyer = &parties[*b];
                let shop = &parties[*m];
                let part = t.key(1 + phase as u8);
                let first = cap / 3;
                let value = if phase == 0 { first } else { cap - first };
                let paid = if phase == 0 { first } else { *cap };
                let authorize = |v: i128| {
                    t.authorize(
                        shop,
                        "pay_part",
                        (id, &part, v).into_val(e),
                        &[transfer(shop, buyer, v)],
                    )
                };
                if phase == 1 {
                    authorize(value + 1);
                    assert_eq!(
                        c.try_pay_part(id, &part, &(value + 1)),
                        Err(Ok(Error::Overpay))
                    );
                    assert_eq!(
                        c.try_get_installment(id, &phase),
                        Err(Ok(Error::MissingPart))
                    );
                    assert_eq!(c.get_order(id).paid, first);
                }
                authorize(value);
                c.pay_part(id, &part, &value);
                expected[*b] += value;
                expected[*m] -= value;
                authorize(value);
                assert_eq!(
                    c.try_pay_part(id, &part, &value),
                    Err(Ok(Error::DuplicatePart))
                );
                assert_eq!(
                    c.get_order(id),
                    Order {
                        buyer: buyer.clone(),
                        merchant: shop.clone(),
                        asset: t.asset.clone(),
                        amount: *amount,
                        approved: *cap,
                        paid,
                        count: phase + 1,
                        ledger: 100,
                        approval_ledger: 101
                    }
                );
                assert_eq!(
                    c.get_installment(id, &phase),
                    Installment {
                        id: part,
                        amount: value,
                        paid,
                        ledger
                    }
                );
                assert_eq!(token.balance(buyer), expected[*b]);
                assert_eq!(token.balance(shop), expected[*m]);
            }
            check(&expected);
        }
        for (id, _, _, _, cap) in &orders {
            e.cost_estimate().budget().reset_default();
            assert_eq!(c.get_installment(id, &0).paid, cap / 3);
            assert_eq!(c.get_order(id).paid, *cap);
        }
    }

    #[test]
    fn compiled_batches_smoke() {
        cohort(false, 4);
        cohort(true, 4);
    }

    #[test]
    #[ignore = "run npm run test:contracts -- --scale for the 1,024-order matrix"]
    fn compiled_batches_reconcile_native_and_credit_orders() {
        cohort(false, 64);
        cohort(true, 64);
        std::println!("Reconciled 1,024 orders across two hosts, 10,240 attempted writes.");
    }
}
