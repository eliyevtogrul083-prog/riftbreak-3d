import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    game: "RIFTBREAK 3D",
    heroes: ["VEX", "KRONOS", "TITAN", "VOLT", "LYRA"],
    timestamp: new Date().toISOString(),
  });
}
