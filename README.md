<p align="center">
  <a href="https://nextwise-pi.vercel.app/">
    <img src="docs/nextwise.svg" width="240" alt="nextwise">
  </a>
</p>

<p align="center">
  <strong>Stop planning. Start doing.</strong><br>
  Pick a task that fits your time and energy, then track how long you spend on it.
</p>

<p align="center">
  <a href="https://nextwise-pi.vercel.app/today">Open Nextwise</a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="docs/deployment.md">Deployment</a>
</p>

## Try it in 15 minutes

1. In **Inbox**, type `Review lecture notes tomorrow`. Nextwise turns “tomorrow” into a deadline.
2. In **Today**, open **Focus settings** and choose **15 min** and your energy level. Check the suggested task and why it fits.
3. Start a **Focus** session. If you run out of time, choose **Partially done** to keep the remaining work on your plan.
4. Check **Timeline** for schedule changes, **Review** for session history, and **Insights** for your focus activity over time.

## Where your work lives

You can start as a guest. **Settings** offers optional sign-in, work hours, and appearance controls.

Nextwise stores tasks, sessions, and preferences in **IndexedDB**. Tabs in the same browser profile share updates. Guest and signed-in workspaces stay separate, so signing out brings you back to your guest tasks.

**There’s no cross-device sync.** Clearing site data can erase your work. Anyone using your browser profile can open the guest workspace.

## Run locally

Use Node.js 24 or newer and npm. Guest mode needs no API keys.

```sh
git clone https://github.com/kyleooi443/Nextwise.git
cd Nextwise
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) or the address printed in the terminal. For optional account features, follow the [Supabase Auth and Upstash Redis setup](docs/authentication.md).

## Check your changes

```sh
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test lib/*.test.mjs lib/auth/*.test.mjs
npm run lint
npm run build
```

The app uses Next.js and TypeScript. Vercel deploys `main` to production. See the [release checklist](docs/deployment.md) and [brand guidelines](docs/brand-implementation.md).
