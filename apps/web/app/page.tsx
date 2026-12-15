import { redirect } from "next/navigation";
import { COMPANIES } from "@retail-pulse/core";

export default function Home() {
  redirect(`/c/${COMPANIES[0]!.ticker}`);
}
