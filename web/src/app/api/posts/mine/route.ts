import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { myPosts } from "@/lib/posts";

// A farmer's own posts only.
export async function GET(req: NextRequest) {
  const a = requireUser(req, "farmer");
  if (!a.ok) return a.response;
  return NextResponse.json({ posts: myPosts(a.value.id) });
}
