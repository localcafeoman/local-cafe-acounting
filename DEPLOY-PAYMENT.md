# Online payment (Amwal Pay) – one-time server setup

The payment server lives in `functions/` (one function, `amwal`, region me-central1).
It needs the Firebase **Blaze** plan.

Deploy (also uploads `firestore.rules`) from Google Cloud Shell (https://shell.cloud.google.com), signed in with the Firebase owner account:

```
git clone https://github.com/localcafeoman/local-cafe-acounting && cd local-cafe-acounting/functions && npm ci && cd .. && npx -y firebase-tools@latest login --no-localhost && npx -y firebase-tools@latest deploy --only functions,firestore:rules --project local-cafe-39e3a --force
```

Then in the app: Settings › الدفع أونلاين (أمول باي): Merchant ID, Terminal ID, Secure Key, account type, enable.
The secure key is written to `paykeys/amwal` (no app can read it back; only the function reads it).
To switch to another merchant account later, type the new details in the same form and save. No code change.

## Daily email report
Functions `dailyReport` (every day 00:00 Asia/Muscat, emails the day that ended) and `reportNow` (owner test button).
Settings › التقرير اليومي بالإيميل: recipients, Gmail address, Gmail App Password (stored in `paykeys/mail`, write-only).
