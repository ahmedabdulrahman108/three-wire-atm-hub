import { createFileRoute, redirect } from "@tanstack/react-router";

// The portal has no public pages: "/" sends everyone to the dashboard, and the sign-in gate takes over from there.
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Three Wire ATM" },
      { name: "description", content: "Three Wire ATM operations portal: machines, visits, photo review and reports." },
      { property: "og:title", content: "Three Wire ATM" },
      { property: "og:description", content: "Three Wire ATM operations portal: machines, visits, photo review and reports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/app/$page", params: { page: "dashboard" } });
  },
});
