# Credit Card Benefits Tracker

An independent add-on for Wealthfolio.
Tested with Wealthfolio 3.14.1 web.

## Install

1. Download `family-toolkit-card-benefits-0.1.0.zip` from [GitHub Releases](https://github.com/jarehart/wealthfolio-card-benefits/releases/latest), or build it from source.
2. In Wealthfolio, open **Settings → Add-ons → Install from file**.
3. Select the installable ZIP, review the permissions, and open the add-on from the sidebar.

## Use

Open **Card Benefits** and select an existing credit card. Enable that card in Wealthfolio Spending to estimate rewards and detect posted credits and fees. Select its card program and anniversary as needed. In **Points & Perks**, record an issuer balance, set card earning rules, or adjust individual transactions. The estimates depend on synced activity and cannot determine all issuer caps, offers, or redemptions.

## Access and privacy

- `accounts.getAll` lists accounts in the active profile.
- `spending.getContext` checks Spending enrollment.
- `spending.getCategories` reads the labels and IDs used by category rules.
- `activities.searchCashActivities` reads posted and related activity used in scoped card estimates.

[Privacy notes](PRIVACY.md)

## Build from source

Requires Node.js 22.18 or newer, pnpm 9.15.4, and Python 3.

```sh
pnpm install --frozen-lockfile
pnpm verify
```

The installable ZIP and SHA-256 checksum are written to `dist/`. Tests use synthetic data.

## License

[MIT](LICENSE) for the original add-on code. See the [third-party notices](THIRD_PARTY_NOTICES.md)
for bundled libraries. Wealthfolio supplies the host runtime.

[Made by Jonathan](https://jarehart.com/)
