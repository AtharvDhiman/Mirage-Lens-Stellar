#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, symbol_short,
    token::TokenClient, xdr::ToXdr, Address, Bytes, BytesN, Env, Executable,
};

const TESTNET: &[u8] = b"Test SDF Network ; September 2015";
const XLM: &str = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const USDC: &str = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const ISSUER: &str = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const MAX_PARTS: u32 = 32;
const REFRESH_BELOW: u32 = 300_000;
const EXTEND_TO: u32 = 1_000_000;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    BadParty = 1,
    BadAsset = 2,
    BadAmount = 3,
    DuplicateOrder = 4,
    MissingOrder = 5,
    AlreadyApproved = 6,
    NoApproval = 7,
    DuplicatePart = 8,
    Overpay = 9,
    Complete = 10,
    EmptyId = 11,
    LastMustClose = 12,
    MissingPart = 13,
    WrongNetwork = 14,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Order {
    pub buyer: Address,
    pub merchant: Address,
    pub asset: Address,
    pub amount: i128,
    pub approved: i128,
    pub paid: i128,
    pub count: u32,
    pub ledger: u32,
    pub approval_ledger: u32,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Installment {
    pub id: BytesN<32>,
    pub amount: i128,
    pub paid: i128,
    pub ledger: u32,
}

#[contracttype]
#[derive(Clone)]
enum Key {
    Order(BytesN<32>),
    Part(BytesN<32>, u32),
    Used(BytesN<32>, BytesN<32>),
}

// Keep each generated event schema discoverable in the contract specification.
macro_rules! receipt {
    ($name:ident) => {
        #[contractevent]
        #[derive(Clone, Debug, Eq, PartialEq)]
        pub struct $name {
            #[topic]
            pub order: BytesN<32>,
            pub buyer: Address,
            pub merchant: Address,
            pub asset: Address,
            pub part: BytesN<32>,
            pub amount: i128,
            pub approved: i128,
            pub paid: i128,
        }
        impl $name {
            fn emit(env: &Env, order: BytesN<32>, value: Order, amount: i128, part: BytesN<32>) {
                Self {
                    order,
                    buyer: value.buyer,
                    merchant: value.merchant,
                    asset: value.asset,
                    amount,
                    approved: value.approved,
                    paid: value.paid,
                    part,
                }
                .publish(env);
            }
        }
    };
}
receipt!(Purchase);
receipt!(Approval);
receipt!(Refund);

#[contract]
pub struct RefundLens;

fn validate(amount: i128) -> Result<(), Error> {
    if !(1..=i64::MAX as i128).contains(&amount) {
        return Err(Error::BadAmount);
    }
    Ok(())
}

fn check_network(env: &Env) -> Result<(), Error> {
    if env.ledger().network_id()
        != env
            .crypto()
            .sha256(&Bytes::from_slice(env, TESTNET))
            .to_bytes()
    {
        return Err(Error::WrongNetwork);
    }
    Ok(())
}

fn empty(env: &Env) -> BytesN<32> {
    BytesN::from_array(env, &[0; 32])
}

fn extend(env: &Env, key: &Key) {
    env.storage()
        .persistent()
        .extend_ttl(key, REFRESH_BELOW, EXTEND_TO);
}

fn refresh(env: &Env, id: &BytesN<32>) {
    extend(env, &Key::Order(id.clone()));
    env.storage()
        .instance()
        .extend_ttl(REFRESH_BELOW, EXTEND_TO);
}

fn write(env: &Env, id: &BytesN<32>, value: &Order) {
    env.storage()
        .persistent()
        .set(&Key::Order(id.clone()), value);
    refresh(env, id);
}

#[contractimpl]
impl RefundLens {
    pub fn buy(
        env: &Env,
        buyer: Address,
        merchant: Address,
        nonce: BytesN<32>,
        asset: Address,
        amount: i128,
    ) -> Result<BytesN<32>, Error> {
        check_network(env)?;
        validate(amount)?;
        if nonce == empty(env) {
            return Err(Error::EmptyId);
        }
        let issuer = Address::from_str(env, ISSUER);
        if buyer == merchant
            || buyer == issuer
            || merchant == issuer
            || buyer.executable() != Some(Executable::Account)
            || merchant.executable() != Some(Executable::Account)
        {
            return Err(Error::BadParty);
        }
        if asset != Address::from_str(env, XLM) && asset != Address::from_str(env, USDC) {
            return Err(Error::BadAsset);
        }
        buyer.require_auth();
        let encoded = (
            symbol_short!("lens_v1"),
            buyer.clone(),
            merchant.clone(),
            nonce,
        )
            .to_xdr(env);
        let id = env.crypto().sha256(&encoded).to_bytes();
        if env.storage().persistent().has(&Key::Order(id.clone())) {
            return Err(Error::DuplicateOrder);
        }
        TokenClient::new(env, &asset).transfer(&buyer, &merchant, &amount);
        let state = Order {
            buyer,
            merchant,
            asset,
            amount,
            approved: 0,
            paid: 0,
            count: 0,
            ledger: env.ledger().sequence(),
            approval_ledger: 0,
        };
        write(env, &id, &state);
        Purchase::emit(env, id.clone(), state, amount, empty(env));
        Ok(id)
    }

    pub fn approve_refund(env: &Env, id: BytesN<32>, total: i128) -> Result<(), Error> {
        let mut state = Self::get_order(env, id.clone())?;
        state.merchant.require_auth();
        if state.approved != 0 {
            return Err(Error::AlreadyApproved);
        }
        validate(total)?;
        if total > state.amount {
            return Err(Error::BadAmount);
        }
        state.approved = total;
        state.approval_ledger = env.ledger().sequence();
        write(env, &id, &state);
        Approval::emit(env, id, state, total, empty(env));
        Ok(())
    }

    pub fn pay_part(
        env: &Env,
        id: BytesN<32>,
        part: BytesN<32>,
        amount: i128,
    ) -> Result<(), Error> {
        let mut state = Self::get_order(env, id.clone())?;
        state.merchant.require_auth();
        if state.approved == 0 {
            return Err(Error::NoApproval);
        }
        if part == empty(env) {
            return Err(Error::EmptyId);
        }
        let guard = Key::Used(id.clone(), part.clone());
        let store = env.storage().persistent();
        if store.has(&guard) {
            return Err(Error::DuplicatePart);
        }
        if state.paid == state.approved {
            return Err(Error::Complete);
        }
        validate(amount)?;
        let paid = state.paid.checked_add(amount).ok_or(Error::Overpay)?;
        if paid > state.approved {
            return Err(Error::Overpay);
        }
        let count = state.count.checked_add(1).ok_or(Error::LastMustClose)?;
        if count > MAX_PARTS || (count == MAX_PARTS && paid != state.approved) {
            return Err(Error::LastMustClose);
        }
        let key = Key::Part(id.clone(), state.count);
        if store.has(&key) {
            return Err(Error::DuplicatePart);
        }
        TokenClient::new(env, &state.asset).transfer(&state.merchant, &state.buyer, &amount);
        store.set(
            &key,
            &Installment {
                id: part.clone(),
                amount,
                paid,
                ledger: env.ledger().sequence(),
            },
        );
        store.set(&guard, &state.count);
        extend(env, &key);
        extend(env, &guard);
        state.paid = paid;
        state.count = count;
        write(env, &id, &state);
        Refund::emit(env, id, state, amount, part);
        Ok(())
    }

    pub fn get_order(env: &Env, id: BytesN<32>) -> Result<Order, Error> {
        check_network(env)?;
        env.storage()
            .persistent()
            .get(&Key::Order(id))
            .ok_or(Error::MissingOrder)
    }

    pub fn get_installment(env: &Env, id: BytesN<32>, index: u32) -> Result<Installment, Error> {
        check_network(env)?;
        env.storage()
            .persistent()
            .get(&Key::Part(id, index))
            .ok_or(Error::MissingPart)
    }

    /// Any caller can pay rent for an order and one indexed receipt at a time.
    pub fn maintain(env: &Env, id: BytesN<32>, index: u32) -> Result<(), Error> {
        let order = Self::get_order(env, id.clone())?;
        if order.count > 0 {
            let part = Self::get_installment(env, id.clone(), index)?;
            let guard = Key::Used(id.clone(), part.id);
            if env.storage().persistent().get::<_, u32>(&guard) != Some(index) {
                return Err(Error::MissingPart);
            }
            extend(env, &guard);
            extend(env, &Key::Part(id.clone(), index));
        }
        refresh(env, &id);
        Ok(())
    }
}

#[cfg(test)]
mod tests;
