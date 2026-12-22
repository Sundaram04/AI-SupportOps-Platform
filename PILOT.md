# PostgreSQL pilot on this PC

[Open the pilot](http://127.0.0.1:8096/) · [Production readiness and access requirements](PRODUCTION-READINESS.md) · [Return to README](README.md)

This instance uses PostgreSQL in a separate local Docker container. The original [H2 demo](http://127.0.0.1:8092/) has separate accounts, cookies and data. Neither the installed Windows PostgreSQL service nor the two reference repositories are used by this pilot.

## Test Harbor Checkout

Open [Harbor Checkout](http://127.0.0.1:8096/?project=harbor-checkout). On the Windows account that created the pilot, double-click `Pilot-Logins.cmd` in this folder. Select `pilot.requester` and use **Show password** to access its password. The picker masks it again when the window loses focus. Sign in with the same account in the pilot. Keep the password window open to select the next role. Avoid screenshots and screen sharing.

If the app was open before the update, reload it and sign back in. Starting another role from the blue guide ends your previous session and opens sign-in for the selected account. After sign-in, the same ticket should reopen.

| Step | Role | What to do |
| --- | --- | --- |
| 1 | `pilot.requester` | Open **INC-1042** or choose **Checkout 503** and click **Create scenario**. Select **Suggest solution**, then **Still affected** and report that checkout still returns 503 in a second browser. |
| 2 | `pilot.support` | Click **Prepare change** and read the proposed diff. The expected file is `config/gateway.properties` with one line changing `readiness=/obsolete` to `readiness=/readyz`. |
| 3 | `pilot.tester` | Select **Approve DEV test** only if the change is correct. Read **Runs**. Once checkout and health return 200, select **Verify DEV result** and describe the result. |
| 4 | `pilot.release` | Check the artifact digest and select **Approve production**. This only simulates the operation on this PC. |
| 5 | `pilot.requester` | Check the result and choose **Confirm resolution**. |
| 6 | `pilot.tester` | Review the draft in **Knowledge base**. Provide evidence before publishing. Reopening the incident suspends the lesson. |

**DEV failure** tests the release block. **Canary rollback** exercises a failed canary and recovery handoff. Create each scenario as requester. The simulator checks the actual proposed patch and rejects additional files, lines and commands. Model results can vary. If the diff is invalid, reject it and record the problem. A project may escalate early when the next response is missing or duplicates an earlier remedy.

### Data and credentials

Gemini 3.5 Flash-Lite processes selected incident information, notes and supporting evidence for Harbor Checkout when a user requests a suggestion or change. Use invented data only. Provider billing can apply. The default limit is three model calls per ticket. The separate **Local operations** project stays on local playbooks. A ticket marked **Production** in Harbor still uses the simulator. No cloud resources or GitHub repositories are connected to it.

To update the Gemini key from File Explorer, double-click [Pilot-SetGemini.cmd](Pilot-SetGemini.cmd) under the Windows account that created the pilot. Enter the key at the masked prompt and press Enter. After the save succeeds, choose **Y** to restart the app now or **N** to restart later. Restarting signs users out. Keep the window open while the pilot runs. If an earlier attempt failed with a `Replace` path error, run this launcher again. Leave the encrypted files in the pilot folder untouched.

Alternatively, run the following PowerShell commands from the project root. **Credentials** opens the password picker. **SetGemini** checks a new key with Google's model catalog and encrypts it for the current Windows user. **Restart** restarts only the pilot app on port 8096, preserving PostgreSQL. Use the last two commands together when setting up or replacing a key.

```powershell
.\Pilot.ps1 -Action Credentials -Account pilot.requester
.\Pilot.ps1 -Action SetGemini
.\Pilot.ps1 -Action Restart
```

The pilot saves the Gemini key separately from login passwords in `%LOCALAPPDATA%\AI-SupportOps-Platform\pilot\harbor-gemini.dpapi`. Never put a key in this repository or a ticket. Revoke a superseded key in the provider console after validating its replacement. Admins can disable model access in **Project settings**. **CheckHarbor** is an optional browser test. It creates and closes a new persistent sample and makes live Gemini requests. Run `npm.cmd ci` inside `testing` and install its Chromium browser first.

## Account reference

| Account | What to test |
| --- | --- |
| `pilot.admin` | Project membership, service routes and automation pause |
| `pilot.requester` | Open a synthetic ticket in DEV and try the suggested step |
| `pilot.support` | Investigate the ticket, accept a handoff and record a human fix |
| `pilot.tester` | Review a lesson and inspect the DEV approval queue |
| `pilot.release` | Inspect release review without live deployment rights |
| `pilot.auditor` | Review the history without changing tickets |

The original **Local operations** project uses a separate example service and unverified contact routes. Its change requests go to human support.

The pilot stores eight independently generated passwords in `%LOCALAPPDATA%\AI-SupportOps-Platform\pilot\credentials.dpapi`. The file is encrypted for the current Windows user with [Windows DPAPI](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.protecteddata). Other processes running as this same user may access them. This store is for local testing only. Do not share it, commit it or delete it to reset passwords. A replacement vault cannot unlock existing database credentials.

## Database access

| Field | Value |
| --- | --- |
| Host and port | `127.0.0.1` and `15432` |
| Database | `supportops_pilot` |
| Application login | `supportops_app` |
| Bootstrap administrator | `supportops_bootstrap`, reserved for this isolated container |
| Docker container | `ai-supportops-pilot-postgres` |
| Docker volume | `ai-supportops-pilot-pgdata` |

The application login can read and update its tables. It cannot create roles, databases or objects in the public schema, or change or delete audit entries. The bootstrap account owns the schema. Database transport uses local loopback without TLS for this pilot. Do not expose this port or reuse this setting remotely.

To use a database client, open the credential window for `supportops_app` and use the application login. Keep the bootstrap account separate.

```powershell
.\Pilot.ps1 -Action Credentials -Account supportops_app
```

## Operate the pilot

Run commands individually from the project root. The initial setup has already run. With Docker Desktop running, **Start** starts the existing database if needed and runs the app in the foreground. Use another terminal for other operations.

```powershell
.\Pilot.ps1 -Action Status
.\Pilot.ps1 -Action Verify
.\Pilot.ps1 -Action Stop
.\Pilot.ps1 -Action Start
```

- **Status** checks the labelled Docker instance and database grants. **Verify** checks the server process, all six accounts, project visibility, disabled live delivery and model isolation.
- **Stop** terminates the pilot process and stops only its labelled database container. Close pending work before using it. The data volume is retained. The demo on 8092 stays independent.
- **Start** uses the built JAR and JDK 21. It hashes the account passwords with bcrypt at startup and supplies the application credentials only to that server process. It disables the automatic SQL schema initializer, external scan sources, the bridge and live operations. Only the encrypted local key enables Gemini for Harbor. Inherited provider variables are ignored.
- This local script uses Docker Desktop's named pipe, a cached `postgres:17.9-bookworm` image, PostgreSQL 18's `psql.exe`, Spring Security Crypto 7.1.1 and Commons Logging 1.3.6 from the Maven cache. The installed JDK can be supplied with `-JdkHome`.
- For a **new, separate machine** with these prerequisites and a packaged JAR, use **Initialize** once, **Provision** once, then **Start**. Run **Seed** once in a second terminal after startup, before **SetGemini**. Configure Gemini and use **Restart** to add Harbor Checkout. Existing credential files and unrelated Docker resources are protected against replacement. Never rerun initialization as a password rotation method.
