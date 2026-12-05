# Shelfmates

A 3D bookshelf for finding your people. Put up the books that made you, add one line on why, and see whose shelf overlaps with yours.

Books say more about a person than a profile does. Shelfmates lets a reader put up a small shelf, then shows the other readers whose shelves overlap with it, with a link to say hello.

## What it does

- **A shelf you can handle.** Books stand on a 3D shelf. Pull one out, turn it over, open it.
- **Every book opens.** A short introduction, three things inside, and a two-minute "Listen" that tells you why the book matters.
- **Your own shelf.** Search for a book, add it, write one line on why. No account needed.
- **Readers like you.** Shelves that share books with yours come first, with the reader's link so you can reach them.

## How it is built

There is no build step. The site is static files:

| File | What it is |
| --- | --- |
| `index.html` | The whole page: markup, styles and code |
| `platform.js` | The adapter between the page and the outside world: Supabase for saved shelves and photos, Open Library for book search and covers |
| `config.js` | Your settings: Supabase address and publishable key |
| `supabase/schema.sql` | The tables for shelves and notes, one photo bucket and the rules for who may write what |
| `audio/` | The recorded "Listen" tracks for the host's books |

Book search and catalogue covers come from [Open Library](https://openlibrary.org). Saved shelves live in [Supabase](https://supabase.com).

## Run it on your computer

```bash
git clone https://github.com/stephytung/shelfmates.git
cd shelfmates
python3 -m http.server 8000
```

Open http://localhost:8000. With `config.js` left empty the page works fully, and shelves are kept in your own browser only.

## Share shelves between visitors

1. Create a free project at [supabase.com](https://supabase.com).
2. In **Authentication**, turn on **Allow anonymous sign-ins**. Visitors then save a shelf without registering.
3. In **SQL Editor**, paste the contents of `supabase/schema.sql` and run it.
4. In **Project Settings**, copy the project URL and the **publishable** key into `config.js`.

The publishable key is meant to be public. Never put the secret key or the database password in this repository.

## Put it online

Any static host works. On Vercel or Cloudflare Pages, import the repository, leave the build command empty and use the repository root as the output folder.

## Ideas for what comes next

- Comments on a book, from everyone who has it on their shelf
- Find people by book
- Import a shelf from Goodreads

Issues and pull requests are welcome.

## Licence

The code is under the [MIT licence](LICENSE). Book covers are loaded from Open Library (five from Kobo's image server) and belong to their publishers. No cover files are stored in this repository. The book introductions on the host's shelf are original summaries with their sources listed on each book.
