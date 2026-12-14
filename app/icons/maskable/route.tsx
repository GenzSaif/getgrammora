import { grammoraIcon } from "../render";

export const dynamic = "force-static";

export function GET() {
  return grammoraIcon(512, "maskable");
}
