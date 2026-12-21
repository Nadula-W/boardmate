# BoardMate • Node.js and MongoDB Atlas

One Node.js service hosts the compiled React app and the API. Atlas stores accounts, sessions, groups, QR images and receipts. No local disk storage is needed. This release starts fresh and does not migrate previous versions.

## Deploy on Render

1. Create an Atlas cluster. Add a dedicated database user with readWrite on boardmate. Copy the Node.js driver URI, replace the placeholders and URL-encode special characters in the password. Keep this URI private.
2. Push the contents of BoardMateNode to a private GitHub repository with render.yaml and package.json at the root. Include public, which contains the built frontend. Never commit .env.
3. In Render create a Blueprint from this repository. Supply MONGODB_URI as a secret. Review the plan before deploying. For manual deployment choose a Node web service, Node 24, build command `npm ci --omit=dev`, start command `npm start`, NODE_ENV=production and MONGODB_URI. The database name defaults to boardmate.
4. Add the service's outbound IP ranges from Render to the Atlas IP access list. If the first startup timed out while doing this, redeploy. Use the HTTPS service URL. Check /health for {"ok":true} and register the first account.
5. Try a sample house first. Confirm the account still works after a restart. For shared use restrict access to trusted residents through a gateway, configure backups and test with fictional details before adding personal information.

[Render and Atlas setup](https://render.com/docs/connect-to-mongodb-atlas) · [Blueprint reference](https://render.com/docs/blueprint-spec)

## Local development

Install Node 24. Copy .env.example to .env and enter a development Atlas URI. Allow your IP in Atlas. Leave NODE_ENV unset locally. Run `npm ci` followed by `npm start`. Open http://127.0.0.1:8095. The server requires MongoDB transactions, so a local MongoDB must run as a replica set. There is no fallback database.

Run `npm test` for type checks and the repeat test. Run `npm run build` after frontend edits and commit the updated public files. With the app running on port 8095 against a disposable database, run `python test.py` for the integration tests. These create accounts and ledger data.

## Scope

Sessions expire after eight hours. Registration is open to anyone who can access the app. There is no password recovery or email verification. The ledger is one document per group, intended for small households. Monitor database size as receipts accumulate. A sleeping service processes missed repeats when a group is next loaded. While running, the server checks every five minutes.
The fund manager completes their profile including a bank-provided QR image and creates a group with Rs. 1,000 per month due on the 10th. Open Members, copy the private invite and share with the other eight residents. Each friend registers, completes their profile and enters the code under Groups. Reset the invite after everyone joins. On mobile use More to access Members, Fund, Settings and Reports. Use a zero monthly amount for trips without a fund.

The owner is the default fund recipient. Admins can verify contributions, including their own, and mark claims reimbursed. Everyone in a group can see expenses, receipts, member details and QR images, and can record purchases on behalf of others. Use trusted groups. Personal debts refer to member-to-member balances and are group-visible. Sample houses cannot invite other people. Do not enter bank login credentials.

The profile form includes a built-in Sri Lankan bank list and common branch choices. Use “Other / not listed” to enter a bank or branch that is not included.

## Daily use

- Choose Add expense. Personal money divides a purchase among selected people. Equal, exact, percentage and weighted splits support a payer outside the split. Rounding is distributed in cents. Common fund deducts once without creating personal debts. Reimburse from fund reserves available money until an admin records reimbursement or rejects the request.
- Expenses shows all entries. Select one to inspect, repeat, dispute or reverse. Correct a mistake by reversing and re-entering. Once later payments exist, enter a correcting debt instead. History retains reversed entries. Admins can schedule monthly repeats of recorded purchases, starting one month from today, with fixed amounts and participants. Check Settings for active repeats. Monthly expenses catch up when the group is opened or refreshed. Insufficient funds stop a repeating fund purchase.
- Fund shows current cash and reserves. Select a month to see amounts due from the month each member joined. Changing the monthly amount takes effect next month. Balances carry over. The bell shows in-app reminders, pending reviews and group activity. No external email, SMS or push service is connected.
- Settle up lets the sender choose original open pairs or simplified routes. Reciprocal pair debts are netted. A confirmed simplified payment recalculates the remaining routes. The Expenses history retains the original purchases and transfers. Plans minimize transaction count for up to 15 nonzero accounts. Larger groups use a greedy plan. An admin can clear a fully balanced cycle.
- Transfer externally or use cash. Pay opens the recipient's bank details. Mark as sent records the payment only. One pending transfer at a time per group prevents overlapping plans. The recipient confirms or rejects via the bell. The sender can withdraw an incorrect submission. Only confirmed payments change balances. Partial payments are supported.
- Reports includes month and day filters, CSV export for the whole ledger and browser print to PDF. Use Refresh to load changes immediately. The main screen refreshes once a minute when visible. The app needs a live connection. Home-screen installation depends on browser and HTTPS support.

