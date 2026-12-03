# Paperboat

**[Play Paperboat](https://tianyi-2000.github.io/paperboat/)**

A little paper sailboat on an endless paper sea: a fork of **[Papertrails](https://github.com/xikhar/papertrails)** by Shikhar (MIT), whose pop-up paper-book world, art, engine and sounds this builds on. The original walking game is still here: add `?walk=1` to the URL.

![Sailing past an island](docs/shots/2026-12-03-sailing-past-island.jpg)

```
npm ci && npm run dev      # http://127.0.0.1:5273/
node scripts/test-sailing.mjs   # sailing maths checks
node scripts/sea-map.mjs 7      # ASCII map of the islands for a seed
```
W / S sail up / down · A / D rudder · Tab chart · N night · M music · V view · `?seed=N` another sea

## Where to read what

| File | What's in it |
|---|---|
| [docs/WALKTHROUGH.zh.md](docs/WALKTHROUGH.zh.md) | 中文总览: where things stand, what's decided, what's waiting for Tianyi |
| [progress.md](progress.md) | One entry per working session: did / changed / why / stuck / next |
| [decisions.md](decisions.md) | Every design decision with the options and why |
| [issues.md](issues.md) | Every problem found, with status |
| [architecture.md](architecture.md) | The current design: boat, sailing, island generator, sea shader |
| [docs/shots/](docs/shots/) | Screenshots per milestone |

---

## Upstream README (Papertrails)


[Play Papertrails](https://xikhar.github.io/papertrails/)

<img src="screenshots/hero.png" alt="Papertrails — a traveller exploring the paper world" width="100%">

<img src="screenshots/village.png" alt="Papertrails — the paper village by day" width="100%">

<img src="screenshots/village-night.png" alt="Papertrails — the village illuminated at night" width="100%">
