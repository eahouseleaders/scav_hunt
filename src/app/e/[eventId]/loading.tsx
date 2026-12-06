import { ListSkeleton } from "@/components/skeletons";

// Shown inside the event shell (header + tab bar) while a tab's page streams in.
export default function EventLoading() {
  return <ListSkeleton label="Loading…" />;
}
