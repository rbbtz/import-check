# Import Check

**A new customer sent 243 rows. 137 can load now, and one answer frees 78 more.**

**[Open the live demo](https://rbbtz.github.io/import-check/)**

![A strip with one tick for each of 243 rows, above the questions for the customer and the checked spreadsheet](docs/screenshot.png)

The equipment list is invented. The mistakes in it are the kind real spreadsheets have.

---

## The problem

Customers cannot use a product until their data is in it. That data arrives as a spreadsheet with mixed dates, shortened codes and words the product does not know.

Two things go wrong. A script guesses, and wrong data loads without anyone noticing. Or a person emails about each bad row, and the launch slips by a week.

## Who it is for

**Primary user:** an implementation manager bringing a new customer onto a product.

**Job to be done:** when a customer sends their file, load what is safe and give me the fewest questions that clear the rest.

## What it does

| Feature | Why it is there |
|---|---|
| Matches the customer's columns to the product's | "Asset #" and "Item code" are the same thing |
| Fixes only what has one possible answer | `$1,200.50` can only mean one amount |
| Turns everything else into a question | 85 unclear dates are one question, not 85 |
| Shows how many rows each answer frees | Tells you what to ask first |
| Writes the message to the customer | Uses the row numbers in their own file |
| Keeps the original beside every fix | The customer can check the work |
| Saves a recipe | The next file from this customer uses the same matches and answers |
| Reads your own import template | It checks for your product, not just the sample one |
| Compares with the last file | Only new and changed rows need a second look |

A recipe holds column names, settings and answers. It does not hold the customer's rows.

To run it on a schedule:

```
node bin/import-check.js customer.csv --template product.csv --recipe customer.json --last clean.csv --out clean.csv --letter letter.txt
```

It exits with an error when something still needs an answer, so an import can stop and ask.

## What it will not guess

- **`03/04/2024`** is March 4 or April 3. The tool looks at the rest of the column first. If every clear date is written month first, it follows them. If the column points both ways, it asks.
- **`1.05E+11`** is a long item code that Excel shortened. The missing digits are gone, so only the customer can supply them.
- **`16016`** in a column of six-digit codes has probably lost a zero at the front. The tool suggests the fix and waits for a yes.
- **Two different items with one code.** Loading both would overwrite one of them.

## How it works

Everything runs in the browser. The file is never uploaded.

[`src/schema.js`](src/schema.js) lists what the product expects. Edit that file to check a different kind of import. [`src/check.js`](src/check.js) does the reading, matching and checking with no page code, so it can be tested.

[`scripts/make_sample.py`](scripts/make_sample.py) writes the sample and records every mistake it plants. The tests confirm that each planted mistake is found or fixed. I planted them myself, so this shows the rules work, not how they would do on a stranger's file.

## Decisions and tradeoffs

- **A blocked row beats a wrong row.** A missing record gets noticed. A wrong date does not.
- **Exact copies are dropped without asking.** The message says how many.
- **Cells that could run as formulas are made safe** in the clean file, because someone will open it in a spreadsheet.

## Why it looks this way

The page looks like striped computer paper with a coral highlighter, because the job is reading a long printout and marking what needs an answer. The strip at the top is the whole file, one tick for each row in the customer's own order. Point at a question and its rows stand up. The typeface is Atkinson Hyperlegible, drawn to keep look-alike characters such as 0 and O apart.

The colors come from one set in _A Dictionary of Color Combinations_, which Sanzo Wada began in the 1930s. Every project of mine uses the same set.

## Limits

- It reads CSV files, not Excel workbooks.
- Column matching uses names and patterns in English.
- It does not check values against another system, such as whether a location exists.

## How I would measure it

These are proposed measures. The project has not been tested with users yet.

- **Outcome:** days from receiving a customer's file to having it loaded
- **Leading signal:** rounds of email before a file is complete, with a target of one
- **Guardrail:** automatic fixes a customer later reverses, with a target of zero

## What I would do next

1. Run it on ten real files from past customers and count what it misses.
2. Let the customer answer the questions on a page of their own.
3. Read Excel workbooks directly.

## Run it

Download the folder and open `index.html`. There is nothing to install. Run the tests with Node 20 or later:

```
npm test
```

```
src/check.js             reading, matching, checking and the message
src/recipe.js            recipes, templates and what changed since last time
src/schema.js            what the product expects
src/app.js               interface
data/sample.csv          the invented list
scripts/make_sample.py   writes the list and records its mistakes
bin/                     the command line version
test/                    20 tests
```

## About

I'm [Rob Betz](https://github.com/rbbtz), a product manager in Brooklyn.

MIT License.
