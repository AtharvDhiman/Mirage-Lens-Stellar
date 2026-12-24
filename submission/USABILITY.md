# Merchant and buyer usability protocol

This is a proposed study with synthetic examples. No participant results, adoption or time savings are claimed. The browser checks cover the interactions. They cannot measure user understanding.

## Setup

Use the [partial order](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/demo/partial) on a phone and a desktop. Do not connect a wallet. Ask participants to use only the fictional receipt. Record the task, device class, completion time, outcome and a short explanation with consent. Omit names, account IDs, screenshots and merchant data. Do not ask anyone to share login details or sign a transaction.

## Task cards

Show only the task wording. Keep the expected outcome hidden until the debrief.

| Role | Task | Observable success |
| --- | --- | --- |
| Buyer | The store sent a receipt for 40 XLM. Decide whether the ticket can be closed. | Identifies 25 received, 15 outstanding and explains why the other wallet's transfer cannot close the case. |
| Support | Use the fictional image and give a merchant enough information to investigate. | Finds the discrepancy, exports a masked report, and requests the missing payment or its transaction reference without sharing the image. |
| Merchant | Find every unpaid case and prepare an export of only those cases. | Filters the four orders to one, reports 15 XLM due and no outstanding USDC, and downloads exactly one masked data row. |
| Merchant | Decide whether two equal USDC transfers describe the same payment. | Identifies distinct installment IDs, a total of 2 USDC returned against 2 approved and a 1 USDC net purchase cost. |

## Decision criteria

The primary measure is incorrect closure of an unpaid ticket. Treat any such error as a problem to investigate before a larger trial. Separate successful independent completions from assisted attempts, abandonments and technical failures. Record time to first correct answer. Ask which evidence changed the decision and which details the participant would share.

For a comparison, give half the participants the public transaction links first and the other half the Lens workflow first. Use equivalent fresh cases with different amounts before drawing performance conclusions. Report the sample size, order of exposure, missing data, median time and failure counts. Do not present automated browser timings as human completion times.

[Reproducible software checks](../docs/TEST-RESULTS.md) · [Merchant workflow](../docs/WALLET.md) · [Verification limits](../docs/VERIFICATION.md)
