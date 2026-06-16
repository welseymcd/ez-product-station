import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: BrowserPage,
});

function BrowserPage(): null {
  return null;
}
