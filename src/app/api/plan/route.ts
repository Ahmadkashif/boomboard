import { boardState, branchOf, propose } from "@/product/board";
import { api } from "@/server/api";
import { limit } from "@/server/limit";

/** Everything the board shows, with the forecast brought up to date when it is due. */
export const GET = api(async ({ ws }) => (branchOf(ws.id) ? boardState(ws.id) : { board: null }));

/** Works out a new plan as a draft. */
export const POST = api(({ ws }) => { limit(`plan:${ws.id}`, 30, 60); return propose(ws); });
