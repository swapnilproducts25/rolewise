---
name: prep
description: Build and keep up to date one living interview-prep pack per job, covering the whole hiring process (every round to the offer), refreshed after each stage and delivered as a Google Doc plus an emailed PDF. Use for "prep me for <company>", when /track finds an interview, after a /debrief, or when the process changes.
argument-hint: <job-id> [what changed]
---

# Living interview prep → `applications/<id>/prep.md` (one file per job, updated in place)

One pack per job, for the **whole process**, not just the next call. Created at the first interview and **updated at
every stage change**: a new round booked, a debrief, interviewer names, a take-home, a process explained by the recruiter,
an offer. Each update rewrites `prep.md` (never a new file per round), adds a changelog line, and is re-delivered.

Inputs: `jd.md`, `fit.md`, `answers.md`/cover letter (what was claimed), `profile/story-bank.md` and its reference
stories, `profile/master-cv.yaml`, tracker history (rounds, dates, names), recruiter emails (Gmail: the process,
interviewers, rules such as "no AI tools"), every `debrief-*.md` for the job, `coach/learnings.md` → Interview observations.

## Research (first build; refresh what's stale on updates)
- Company: business model, products, metrics, funding/financials, news in the last 6 months, competitors, leadership,
  and the **likely product or team this role sits in** (name it, and make confirming it a question).
- Interviewers (when named): background and what they likely probe. Look only, no connection requests.
- **Process:** the recruiter's emails first; then Glassdoor/Blind/LinkedIn posts for this company and level; otherwise
  the usual loop for this level and function. Mark each stage *confirmed* or *expected*.

## Pack structure (`prep.md`)
0. **Where you are**: current stage, next round (date, time in the user's zone, format, who), the three things to do
   before it, and a **changelog** (date: what changed in this version).
1. **Process map**: every stage to the offer in a table (stage, who, what they test, status ✓ done / ▶ next / ○ later,
   date), confirmed vs expected.
2. **Company and role in 60 seconds**: mission, product, why the user fits (3 proofs), honest risks and how to handle each.
3. **Pitch**: tell-me-about-yourself (90 s) for this role, the 45-second version, why this company, the gap line.
4. **Story playbook**: the 6–8 stories this process needs, **rewritten for this role** from the story bank: headline,
   speakable script in "I", the metric, why it matters *here*, likely probes with safe answers. Facts only from
   `master-cv.yaml` / `story-bank.md`; respect every caution there (numbers not to quote, [VERIFY] items).
5. **Round-by-round**: one section per stage. The **next** round in full depth (what they test, likely questions →
   story, drills, questions to ask this interviewer); later rounds in outline, deepened as they come up. Done rounds
   keep a two-line summary and what was learned (from the debrief).
6. **Drills and cases**: the 2–4 exercises this profession is tested on at this level, in the company's context, each
   with a strong answer outline (for PMs: product sense, execution/metrics, strategy, technical/AI, a take-home approach).
7. **Questions to ask**, by interviewer type (recruiter, hiring manager, peers, engineering/data, executive).
8. **30-60-90**.
9. **Debriefs and lessons** so far: what landed, what didn't, what to change in the next round.
10. **Offer and negotiation**: market range for the role and location, the user's floor (`preferences.yaml`), stance
    and scripts. Outline early; full detail once a final round or offer is near (with `/negotiate`).
11. **Watch-outs**: claims not to make, open [VERIFY] items, logistics rules (no AI or recording tools, camera, time zone).

Keep it scannable on a phone: short paragraphs, bullets, tables for mappings, the next round's essentials near the top.

## Deliver (after the first build and every update)
1. `python scripts/prep_doc.py <id>` → `prep.html`, `prep.gdoc.md` and the PDF (with a `sha256:` file reference).
2. **Google Doc** (live version): Drive `create_file` with `textContent` = the contents of `prep.gdoc.md`,
   `contentMimeType: text/markdown` (Drive converts it to a formatted Google Doc; Drive uploads don't take file
   references), title "Interview prep - <Company> - <Role>", parent = `prep_folder_id` in `profile/user.yaml` (the
   first time: create the folder "Interview prep" inside the Rolewise Drive folder and save its id). A timeout can still
   have created the file: search the folder before retrying. Rename the job's previous doc (tracker `prep_doc_id`) with
   update_file to "(old) <title>" (renaming is not deleting; never trash it without the user's yes). Save the new one:
   `tracker.py update <id> --set prep_doc_id=<id> prep_doc_url=<url> prep_version=<n>`.
3. **Index doc** (`prep_index_doc` in `profile/user.yaml`, the one link the user bookmarks; the first time, create it
   the same way as "Interview prep - start here"): one line per live interview (screening / interviewing / offer):
   company, role, stage, next round, link to the latest doc, plus the update date. Update it in place with Google Docs
   `read_doc` (for the body's end index) then `update_doc`: `deleteContentRange` over the list, `insertText` with the
   new lines, `updateTextStyle` links on each "Open the pack" text.
4. **Email** the user (their own address; standing permission, no need to ask): subject "Interview prep: <Company> -
   <what changed>", the PDF attached by file reference, and a short HTML body: where they are, the next round, the top 3
   things to prepare, what changed in this version, and links to the Google Doc and the index doc.
5. Tracker note ("prep v<n>: <what changed>") and commit.

## When to update (other skills call this)
- `/track` finds an interview invite, a new round, interviewer names, a take-home or an offer → update the pack for that
  stage the same run.
- `/debrief` saved → fold its lessons in (section 9), mark the round done, deepen the next round.
- The daily run: interviews within 3 days whose pack has no section for that round → update.

## After
- Offer a mock interview for the next round: questions one at a time, candid feedback on structure, specificity, metrics.
- After the real interview: `/debrief`, then update this pack.
