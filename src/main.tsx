import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider, createRouter } from "@tanstack/react-router";
// Self-hosted fonts (no CDN) so air-gapped deployments render correctly.
// opsz = Inter with its optical-size axis (Display cut at heading sizes).
import "@fontsource-variable/inter/opsz.css";
import "@fontsource-variable/jetbrains-mono";
import "@/index.css";
import "@/lib/i18n";
import { routeTree } from "@/routeTree.gen";

const router = createRouter({
  routeTree,
  basepath: import.meta.env.BASE_URL,
  defaultPreload: "intent",
  defaultPreloadDelay: 50,
  scrollRestoration: false, // reader panes manage their own scroll memory
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
