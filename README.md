# Wordsmith

Forge your vocabulary, word by word.

A learning game from **Diamond Hands Development**, playable in any browser on phone, tablet or desktop, and
listed under **Learning** in Diamond Hub.

A vocabulary game with two kinds of question:

- **Definitions**: see a word and its part of speech, and pick its meaning from four choices.
- **Context Clues**: read a sentence or a short passage and choose what the highlighted word most likely means.
- **Mixed Forge** shuffles both together.

168 words in seven tiers, matched to grade: Spark (K–1), Ember (2–3), Flame (4–5), Blaze (6–7), Forge (8–9),
Anvil (10–11) and Diamond (12). Each round is ten words, mostly from your tier with a couple of review words from
the tier below, and wrong choices are real definitions from the same tier. Every answer shows the definition and an
example. Get a word right twice in a row to **forge** it; forged words raise your rank from Apprentice to Diamond
Wordsmith. **Read aloud** speaks the question and choices for younger readers.

The word bank is `js/words.js`; add words there (each sentence marks the word with `*asterisks*`).

## Run it

```
python3 -m http.server 8000      # then open http://localhost:8000
```

Any static file server works. Opening `index.html` straight from disk won't work, because browsers block
JavaScript modules on `file://` URLs. There is no build step.

## Deploy on GitHub Pages

Settings → Pages → Deploy from a branch → `main` / root. The `.nojekyll` file is already in place. The game then
lives at `https://diamondhands89.github.io/Vocab-1/`, which is the address Diamond Hub links to.

## Classroom Credits

Wordsmith is a Diamond Hands learning game for **English Language Arts**. Every finished round earns Classroom Credits; the most
a round can earn grows exponentially with the grade the player picks (K–5: 1–10, middle school: 18–54, high school:
94–503). A round under 50% correct earns nothing. A full round is ten words.

- Opened from Diamond Hub, the game knows the student and the hub's address, and tags each round with the student.
- If the game and the hub share a site (both on `diamondhands89.github.io`), the hub reads the rounds directly.
  Otherwise the **Send to Diamond Hub** button on the home screen carries them over in a link.
- Teachers see the credits in Diamond Classroom, under the rules they set for their class (daily or weekly,
  minimum minutes, cap, minimum grade, and only courses aligned with English Language Arts).

`js/classroom.js` is shared, unchanged, with Diamond Hub and the other learning games; `js/kit.js` and
`css/kit.css` are shared by the games. Update every copy together.

## Files

```
index.html        screens: home, round, results, word forge
css/style.css     look
js/main.js        the game
js/words.js       the word bank
js/classroom.js   Classroom Credits (shared with Diamond Hub)
js/kit.js         shared game helpers: grade picker, sound, confetti, storage
css/kit.css       shared styles for the grade picker and Classroom Credits card
icon.svg          favicon
```
