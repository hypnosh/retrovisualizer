import { createFileRoute } from "@tanstack/react-router";
import Visualizer from "@/components/Visualizer";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Audio Visualizer — Retro 80s LED Equalizer" },
      { name: "description", content: "Visualize mic, file or tab audio as a retro pixel LED equalizer." },
      { property: "og:title", content: "Audio Visualizer" },
      { property: "og:description", content: "Visualize mic, file or tab audio as a retro pixel LED equalizer." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="min-h-screen bg-background font-pixel text-foreground">
      <header className="pixel-panel mx-auto mt-4 max-w-5xl px-4 py-4 sm:mx-6 lg:mx-auto">
        <h1 className="text-sm sm:text-lg">Audio Visualizer</h1>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-0">
        <Visualizer />
      </main>
    </div>
  );
}
