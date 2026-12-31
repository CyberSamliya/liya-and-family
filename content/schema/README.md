# Content guide for Gemini and other content authors (schema 1.0)

Reviewed lessons and questions go into Ewket Kids as data. No website code changes are needed.

| File | What it is |
|---|---|
| `lesson-package.schema.json` | JSON Schema for a full package: course, skills, lessons and questions |
| `assessment-item.schema.json` | JSON Schema for one question, for any bank |
| `example-package.json` | A complete, valid package for one skill. Copy its shape |
| `example-pictures.json` | One example of each picture for time, money, measuring, graphs, fractions and shapes |
| `example-questions.csv` | A valid sheet that adds questions to a skill that already exists |

The example content is an engineering sample. No educator has reviewed it.

## How a package is built

Grade → Subject → Unit → Skill → Lesson → Activity → Assessment.

A package has one `course` and a list of `bundles`. A bundle is one skill with its lessons and all its questions. The bundle is what gets reviewed, versioned and published.

### Rules for IDs

- Lowercase letters, digits and single hyphens. Pattern: `g3-math-arrays`, `g3-math-arrays-lesson`, `g3-math-arrays-check-a-1`.
- An ID never changes and is never used for something else. To change content, keep the ID and send the package again; it is saved as a new version.
- To build on an existing public lesson, put its current ID in `legacyLessonId` (for example `3-math-2`). Do not rename existing lessons.
- Question references in the content export, such as `3-math#q01`, are export labels. Do not use them as question IDs.

### What each lesson needs

| Requirement | Field |
|---|---|
| Objectives, prerequisites | `objectives`; `prerequisites` on the skill |
| Standard ID, source and version | `standards` on the skill: `id`, `source`, `version` |
| Explanation and visual examples | `blocks` (`text`, `model`, `example`, `builder`, `media`) |
| Guided and independent practice | questions with `use: "guided"` and `use: "practice"` |
| Different explanation when a learner struggles | `remediation` |
| Enrichment, family guidance, offline activity | `enrichment`, `parentGuidance`, `offscreenActivity` |
| Printable, narration, accessibility | `printable`, `narration`, `accessibilityNotes` |
| Pictures or sound | `media` with `alt`, `creator`, `license`; audio needs a transcript, video also needs captions |

Most pictures need no file. Describe them with numbers, such as `{"kind":"array","rows":3,"cols":5}`, and the site draws them and writes the text description. The importer refuses a picture that cannot be read, such as a bar that ends between two lines.

| Topic | Kinds |
|---|---|
| Multiplication, division, area | `groups`, `array`, `area`, `areaparts`, `numberline`, `bar`, `facttable` |
| Rounding, adding, subtracting | `markedline`, `jumpline` |
| Fractions | `fraction` (bars or circles), `fractionline` |
| Time and money | `clock`, `money` |
| Measuring | `ruler`, `beaker`, `scale` |
| Graphs | `picturegraph`, `bargraph`, `lineplot` |
| Shapes and perimeter | `polygon` |

`example-pictures.json` has a working example of each newer kind. The text description says what a child can see, not the answer: a clock says where the hands point, not the time. Coins show a letter and a name. Set `showAmounts` to print what they are worth.

Two cautions. A `polygon` description lists square corners, equal sides and parallel sides when `showMarks` is on, so turn it off if finding those is the question. Not every shape fits the grid exactly: the importer warns when two sides or a corner only look equal or square. Always look at the preview on the content check page too: long side labels in a tight corner can touch.

### Question banks

| `use` | Purpose | Smallest number per skill | Counts toward skill level |
|---|---|---|---|
| `guided` | Worked together, with hints | 2 | No |
| `practice` | Independent practice, with feedback | 5 | No |
| `check` | Skill check, forms A and B | 5 in each form | Yes |
| `unit` | Unit assessment, forms A and B | 2 in each form | Yes |
| `placement` | Starting point | 2 | Yes |
| `retention` | Later check | 3 | Yes |
| `challenge` | Optional | 0 | No |

A question belongs to one bank only. **Assessment questions must be new to the learner.** The importer refuses a `check`, `unit`, `placement` or `retention` question whose wording matches a practice question or any question in the 176 public lessons. It compares wording only, so please also avoid rewording a practice question into a test question.

Forms A and B should have the same number of questions at each difficulty.

### Question formats

`choice`, `picture`, `number`, `match`, `order`, `build`, `short`, `parent`. A `parent` question is read by a grown-up with a rubric and is never scored automatically.

- `difficulty`: 1 direct, 2 applied, 3 reasoning.
- `misconception` on a wrong option (or `errors` on a number question) must be an ID from the skill's `misconceptions` list. The learner then sees that misconception's `response`.
- `answerCheck` is arithmetic that must equal the answer, such as `4*3`. The importer works it out and refuses a wrong answer key. Please include it on every number question.
- Text is plain text. HTML is refused.

Do not include a review status. The site tracks that itself, and every import starts as a draft.

## CSV

For questions only; lessons come as JSON. Use every column in the example, in any order. Put `|` between entries.

- `choice`: `options` holds the choices, `answer` is the letter, and `misconceptions` lines up with the options (leave blanks).
- `number`: `misconceptions` holds entries like `add-instead=10`.
- `match`: `options` holds entries like `5 + 5 => 2 × 5`.
- `order`: `options` in the correct order.
- `picture` and `build` need JSON.

## Checking and importing

```bash
node scripts/content.mjs validate package.json            # check only
node scripts/content.mjs import package.json              # check and preview the changes
node scripts/content.mjs import package.json --commit     # save as a draft
node scripts/content.mjs import more.csv --course g3-math --author "Gemini" --commit --update
```

A file with one skill is checked together with every skill already saved. The import stops, even as a preview, if a question copies one from another skill, if an ID belongs to another skill (older versions count), or if the prerequisites form a circle.

An existing skill is never overwritten. Without `--update` the import stops; with it, a new version is saved beside the old one.

## From draft to children

Draft → Validated → In review → Approved → Staging → Production. One step at a time.

- `validated` runs the full technical check again.
- `approved` needs a named reviewer who is not the author, and a note of what was reviewed.
- `production` also needs a person who is not the author. By project rule that is Samra.
- The production build only includes versions that reached `production`, or that the owner released before review with `release`. A released version keeps its real status, and the site tells families that a teacher has not reviewed it.
- `rollback` puts back a version that was live before.
