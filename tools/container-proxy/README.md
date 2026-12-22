# Live container movements (optional)

The **Track a container** page works without this. Set it up only if your unit wants movements to appear inside the tool for Hapag-Lloyd and CMA CGM (with ANL, APL and CNC).

**Not yet tested with real keys.** The addresses and header names come from the shipping lines' public documentation (December 2026). If a line changes its address, set `HLAG_URL` or `CMA_URL` in the worker.

## 1. Get the keys

- **Hapag-Lloyd**: register at https://api-portal.hlag.com, create an application of the type *API Credential* and subscribe to *Track & Trace*. Hapag-Lloyd checks each account first. You receive a client ID and a client secret.
- **CMA CGM**: register at https://api-portal.cma-cgm.com and request *Track and Trace* with the public connection (API key).

Read each line's terms before you accept them, and ask your legal service whether your unit may use the connection for enforcement work. A line can refuse, limit or see your requests.

## 2. Create the worker

1. Sign in at https://dash.cloudflare.com (free account). **Workers & Pages > Create > Create Worker**, give it a name, **Deploy**.
2. **Edit code**, replace everything with `worker.js` from this folder, **Deploy**.
3. **Settings > Variables and Secrets**: add `ACCESS_CODE` (a long code of your own) and the keys, all as type **Secret**.

Never put a key or the access code in this repository: it is public.

## 3. Connect the tool

Open **Track a container > Live movements inside this tool**, enter the worker address and the access code, and press **Save on this computer**. The code is stored unencrypted in that browser. On a shared computer press **Remove** when you finish.
