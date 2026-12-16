# Question Workshop

Contributors use Question Workshop to write, review, and publish certification exam questions. Git stores the question files. PostgreSQL tracks proposals, reviews, and a searchable index of the bank.

## Run locally

Install Node.js 22, npm, and Git. From the repository root, run

```sh
npm ci
npm run dev
```

Open [the workshop](http://127.0.0.1:3100). Use `maintainer@example.test` when creating a local maintainer account.

The launcher starts PostgreSQL, applies migrations, and starts the web app and background worker. It saves local state in `.workshop/`. Press Ctrl+C to stop it.

A fresh clone starts with an empty question bank. To load optional sample questions, put them in `data/pilot/` before the first run. Restarting the app keeps the existing bank.

If you prefer Docker, run `docker compose up --build` and open [the Docker instance](http://127.0.0.1:3101). It uses separate storage.

## Find your way around

| Directory              | What lives here                                                 |
| ---------------------- | --------------------------------------------------------------- |
| [app/](app/)           | Next.js pages, components, and API routes                       |
| [lib/](lib/)           | Question validation, authentication, and database access        |
| [lib/bank/](lib/bank/) | Git operations and question indexing                            |
| [worker/](worker/)     | Background jobs that sync the bank and publish approved changes |
| [data/](data/)         | Question schema and SQL migrations                              |
| [scripts/](scripts/)   | Local startup, migrations, and GitHub setup                     |
| [tests/](tests/)       | Unit and browser tests                                          |

Run `npm test` for unit tests and `npm run typecheck` to check TypeScript.

Local development uses a local Git repository. For publishing to a shared question bank, see [GitHub integration](docs/github.md).
