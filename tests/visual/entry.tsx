// Browser-only visual harness: the production route components and hooks are unchanged.
// Playwright fulfills data requests with synthetic fixtures; no production writes occur.
import React from "react";
import { createRoot } from "react-dom/client";
import {
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";
import { Route as Terminal } from "../../src/routes/tv";
import { Route as Daily } from "../../src/routes/diaria";
import "../../src/styles.css";
import { PanelAvailability } from "../../src/components/PanelAvailability";
import { PanelAdministration } from "../../src/routes/admin";
function FixtureRoot() {
  const path = useRouterState({ select: state => state.location.pathname });
  return path === "/admin" ? <Outlet /> : <PanelAvailability><Outlet /></PanelAvailability>;
}
const root = createRootRoute({ component: FixtureRoot });
const router = createRouter({
  routeTree: root.addChildren([
    createRoute({ getParentRoute: () => root, path: "/admin", component: PanelAdministration }),
    createRoute({ getParentRoute: () => root, path: "/tv", component: Terminal.options.component }),
    createRoute({
      getParentRoute: () => root,
      path: "/diaria",
      component: Daily.options.component,
    }),
  ]),
});
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);

