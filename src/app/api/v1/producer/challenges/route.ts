import { route } from "@/server/api";
import { myChallenges } from "@/server/modules/challenges";

export const GET = route(({ actor }) => myChallenges(actor));
