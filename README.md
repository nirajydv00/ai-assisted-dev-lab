# AI-Assisted Software Development Lab

Resources for a 2-day skill lab (18-19 December 2026) for 3rd-semester B.Tech Computer Science students.

## Layout

```
docs/
  session-plan.md           Two-day plan, timings, changes from the syllabus
  hallucination-types.md    Hallucination categories for the game
survey/
  questions.md              Class survey (Google Form) and level plan
csv-parser/
  Class survey.csv          103 anonymous class survey responses
  index.html                Interactive student survey analysis dashboard
  styles.css                Responsive dashboard styling and themes
  dashboard.js              CSV parsing, analysis, charts, filters, and explorer
day1/
  01-copy-paste-relay/      Chatbot vs in-editor assistant opening demo
    FACILITATOR.md          Facilitation notes
    project/                Starter project
    solution/               Completed solution
```

## Requirements
Python 3.9 or newer. No extra packages for the relay project.

## Student survey dashboard

The dashboard loads `csv-parser/Class survey.csv` directly and computes its
metrics in the browser. Serve the `csv-parser/` directory over HTTP (the browser
does not allow CSV fetching from a `file://` page):

```sh
python3 -m http.server 8000 --directory csv-parser
```

Then open <http://localhost:8000>. Interactive charts use Chart.js from jsDelivr;
the first load needs an internet connection. Filters, the data explorer, and CSV
export work from the original response values without modifying the source file.
