import Panel from "../components/Panel";
import { dashboard } from "../lib/watch.mjs";
export const dynamic = "force-dynamic";
export default async function Home() {
  return <Panel initial={await dashboard()} />;
}
