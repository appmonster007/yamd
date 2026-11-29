---
title: Flashcards
course: Geography
---

# Flashcards

A flashcard is a callout of type `card`. The title is the question and the body is the answer. Run **YAMD: Review Cards** to review the cards in all your notes with spaced repetition (SM-2). Schedules are saved in `.yamd/srs.json`, which you can commit.

A card is identified by its question, so you can edit the answer freely; changing the question starts the card's schedule again. Add `^id` to the title to keep a schedule through question edits.

> [!card] What is the capital of Australia?
> Canberra.

> [!card] Which is the longest river in South America?
> The Amazon.

> [!card] Name the three Baltic states ^baltic
> Estonia, Latvia and Lithuania.
>
> They regained independence in 1991.

> [!card] What causes the tides?
> The gravitational pull of the Moon and, less strongly, the Sun on the oceans.

Cards can use any Markdown in the answer, including math ($e^{i\pi} + 1 = 0$) and lists:

> [!card] What are the primary colours of light?
> - Red
> - Green
> - Blue

## Try it

1. Click **Review 5 cards in this note** above the first card. Read a question, press Space to reveal the answer, then rate it with 1–4.
2. Run **YAMD: Review Flashcards** and pick what to study: this note, its folder, a course, a tag or all notes. The link at the top right of the view changes it.
3. Switch to **Browse** to see every card with its status, next review, interval and ease. Filter by question or note, and click a note name to jump to the card.
4. Reviewed cards come back later (SM-2). Each workspace folder keeps its schedule in its own `.yamd/srs.json`, so a project's schedule can be committed with it.
5. Add a card with `card` and Tab, or **Insert Callout…** and pick *card*.
6. Edit an answer: the schedule stays. Edit a question without a `^id`: it starts again.
7. Copy a card so two cards ask the same question, then run **YAMD: Check This Note**. C003 reports that they would share a schedule, and its fix adds an `^id`.
