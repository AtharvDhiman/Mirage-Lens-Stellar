# Merchant and buyer usability protocol

[Open the volunteer study](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/study) on the device you want to test. This optional pilot uses public Testnet examples and a fictional store receipt. No independent participant results, adoption figures or time savings have been established. For support staff, use the [batch allocation task](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/study/batch) before showing the example answers. The [pilot plan](../docs/MERCHANT-RESEARCH.md) describes a separate comparison with an existing manual process.

## Preview a task

For judging or facilitator rehearsal, choose a task and select **Try a practice run**. Open the example to check your choices or select **Show the explanation**. Practice skips timing, device selection, feedback and response downloads. After a rehearsal, select **Discard and clear**. If someone has already seen an answer, exclude their repeat of that task from any first-attempt analysis.

## Run one task

1. Assign one role and task before showing any answers below. Ask the volunteer to choose the task, go to **Volunteer for a timed task**, select the device class, read the notice, opt in and select **Start task**. They may stop or discard the response at any point. No wallet, sign-in, real receipt or transaction is needed.
2. Choose **Open example**. The ordinary Lens, scanner or merchant view opens in a new tab. For **Buyer · Read a scan**, use **Try sample receipt**. For [Support · Check a provider report](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/study/anchor), use **Compare an anchor refund report** and **Try a mixed refund**. Keep personal images and wallet information out of the task. [Device reports](../docs/PHONE.md) are separate technical checks and cannot count as volunteer responses. If a popup is blocked, **Example didn’t open?** describes how to open the public example manually. Ask the volunteer to use only that example and return to the study tab. Avoid coaching. If the volunteer asks for help, record that distinction in the feedback step.
3. Choose **Record answers** or **I couldn’t finish**. The latter drops any partial answers. Select the outcome and biggest obstacle. If the volunteer tapped **Open example**, they may rate the task from 1 (very difficult) to 7 (very easy) or skip the question. Then select **Review response**. The explanation and specific guidance for wrong or uncertain choices appear only after this step. Ask which evidence affected the decision and what they would share. Avoid recording personal details.
4. The volunteer can inspect **Preview the exact JSON** and choose whether to download `mirage-study.json`. Nothing submits the response. Accept a response file only with separate permission. Never collect the volunteer’s receipt, exported evidence, order history or CSV. **Discard and clear** resets the study in this tab. Delete downloaded files separately, including any saved public reports. Reloading starts over.

## Physical phone checklist

Use a real phone for a physical run. Keep browser automation and human findings in different records.

- Open the study in the phone browser. Check portrait and landscape, larger system text and the device's screen reader. Verify each choice is readable and each step receives focus.
- Test switching between the example and study tabs without losing the task. If tabs are blocked, select **I couldn’t finish** and **A technical problem**. A browser reload can lose an in-memory attempt. Count those losses separately if observed.
- On an export task, inspect the file in the phone's downloads or file app. Record any inability to open the report. Do not ask the volunteer to share a screenshot or the report.
- Before leaving, discard the response and confirm that the device and consent choices are blank. Only collect feedback the volunteer deliberately offers.

## Task key for facilitators

Keep this table out of view until the debrief. The answer codes refer to [the task definitions](../src/study/tasks.ts). The study does not monitor the example tab or inspect downloaded files. Reported choices alone cannot establish that a file was saved or that a reference was checked.

| Task | Observable success | Expected answer codes |
| --- | --- | --- |
| Buyer · Check a refund | Keeps the 40 XLM ticket open. Identifies 25 received, 15 outstanding and a transfer to another wallet. | `ticket=open`, `amount=xlm25`, `transfer=recipient` |
| Support · Save evidence | Saves the masked report and requests 15 XLM or its transaction reference without sharing the image. | `report=masked`, `request=missing` |
| Merchant · Unpaid orders | Filters four archived orders to one with 15 XLM due and no unpaid USDC. The CSV has one data row. | `due=partial`, `rows=one` |
| Merchant · Equal payouts | Identifies distinct installment IDs, 2 USDC returned against 2 approved and a 1 USDC net cost. | `payouts=separate`, `net=one` |
| Support · Check a provider report | Compares the fictional mixed refund in the scanner. Checks the outside payment independently and excludes the fee. | `matched=xlm25`, `action=check`, `fees=none` |
| Buyer · Read a scan | Compares the sample receipt claim with the checked return. Requires a verified payout to the buyer for the difference. | `claim=xlm40`, `returned=xlm25`, `proof=payout` |
| [Support · Trace a receipt total](https://atharvdhiman.github.io/Mirage-Lens-Stellar/#/study/trace) | Uses the 1 USDC example. Both payouts fit. Wait for a complete reference before linking the image. | `possibilities=two`, `selection=wait`, `total=two` |

The trace summary flags choosing the first, latest or both transfers by amount alone. Count a request for more evidence separately from an unsure response. This task tests comprehension of ambiguity.

The scanner exercise measures comprehension of a discrepancy. It cannot establish model accuracy or real customer outcomes. **Check a refund**, **Save evidence** and **Read a scan** use the same partial order. Assign only one of them to each first-time volunteer to prevent answers from carrying over.

## Summarize volunteered responses offline

1. With separate permission, put one copy of each unedited study export directly in `.local/study/` under the repository root. Create the directory if needed. Git ignores it. Keep test fixtures and unrelated JSON elsewhere.
2. With dependencies installed, run `npm run study:summary` from the repository root. It accepts no arguments, uses no network and writes no report file. A missing or empty directory yields no results.
3. Check the valid and rejected counts first. Only regular, unlinked JSON files up to 4 KiB with the exact v1 or v2 fields, task choices and timing rules are accepted. Rejected inputs contribute no answers. Any rejected file or unsafe folder causes a nonzero exit. The tool omits filenames, individual answers, ratings and times from the output.
4. Review incorrect buyer closures and reliance on receipt text first. Check which tasks have technical blocks or incorrect answers and use the reported obstacles to plan follow-up. Delete local copies when the agreed retention period ends.

Each file counts once, including repeated downloads. **Files** includes blocked and abandoned attempts. **Independent** and **Assisted** each show fully correct submissions divided by submissions in that category. **Any wrong** counts a response once if it contains a specific incorrect answer. **Any unsure** counts a response once if any choice was unsure. These columns can overlap. Device and obstacle counts cover all valid submissions.

The second table uses **all valid files for that task** as the denominator. **Answered / all** includes assisted and independent answers. **Correct without help / all** requires a fully correct independent answer. A technical problem or early stop lowers both ratios. These ratios still exclude people who never shared a file.

**Possible repeats** counts files beyond the first with the same task, device class, outcome, obstacle, elapsed seconds, rating and answer choices. Changing JSON field order does not create a new pattern. A missing rating in a legacy file matches an unrated response. Different volunteers can produce identical patterns. The summary reports all files and flags possible repeats for a facilitator to check. It cannot establish the number of people involved.

The third table reports timing and rating groups for each task.

- **Rated / eligible** shows how many v2 attempts with a timer start included a rating. Stopped attempts with a timer start are eligible, too. The median includes only actual ratings. Older exports and skipped ratings contribute no score.
- **Fully correct independent median** uses elapsed seconds for correct, unassisted answers in both versions, rounded to the nearest five seconds. Review this alongside the total attempts and failures because some people stop before finishing.
- For each median, only distinct qualifying response patterns contribute. Copying the same download five times cannot expose its rating or timing through a median. **Rating patterns** and **Time patterns** give the actual group sizes. Each median needs at least five patterns. A dash indicates a smaller group. This safeguard reduces disclosure risk but cannot guarantee anonymity or detect all repeated participation. Treat counts from small groups as confidential too.

[Summary implementation](../scripts/study-summary.ts) · [Synthetic in-memory checks](../tests/study-summary.test.ts)

## Interpreting a response

The [study](../src/study/Study.tsx) uses in-memory choices. Its `mirage-study-v2` file contains only the schema name, task, self-selected device class, answer codes, outcome, biggest obstacle, elapsed seconds and `ease`. Ease is an integer from 1 to 7 or `null` when skipped or unopened. Legacy `mirage-study-v1` files have no ease field. Both versions omit names, free text, addresses, dates, device identifiers and receipts. Ordinary page loads still contact the site host. A file shared by message may reveal its sender through the channel.

- Flag every buyer `ticket=close` as an incorrect closure, even if other choices match. Investigate any such error before a larger trial. Count `unsure` separately.
- For the scanner, flag any answer accepting a receipt marked Paid or corrected scan text as proof of a transfer. The summary counts these choices among answered scanner files. An uncertain answer or an incorrect amount alone does not trigger this warning.
- Report independent and assisted answers separately. Keep abandoned and technical attempts in the denominator. A submitted answer can be incorrect. Record observed missing attempts separately. The files contain no participant IDs for deduplication.
- The timer starts on the first **Open example** tap. It stops at **Record answers** or **I couldn’t finish**. It includes navigation and answer selection, rounds to whole seconds and may be affected by device suspension. A missing start produces `null`. The measure cannot establish time to first correct answer.
- For a comparative trial, counterbalance public transaction links and Lens using fresh cases with different amounts. Collect time to first correct answer separately with consent. Report the sample size, exposure order, missing data, median times and failure counts. Do not present automated browser timings as human completion times.

[Browser checks](../tests/study.spec.ts) · [Reproducible software checks](../docs/TEST-RESULTS.md) · [Merchant workflow](../docs/WALLET.md) · [Verification limits](../docs/VERIFICATION.md)
