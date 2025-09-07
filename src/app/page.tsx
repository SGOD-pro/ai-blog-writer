"use client";
import {
  SignInButton,
  SignUpButton,
  SignedIn,
  SignedOut,
  UserButton,
} from "@clerk/nextjs";
import { useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeHighlight from "rehype-highlight";
export default function Home() {
  const ref = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<string | null>(null);

  async function onClick() {
    const res = await fetch("/api/chat", {
      method: "POST",
      body: JSON.stringify({ message: ref.current?.value }),
      headers: { "Content-Type": "application/json" },
    });
    // setShowTyping(false);
    const reader = res.body?.getReader();
    if (!reader) return;

    const decoder = new TextDecoder();
    let fullMessage = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true }).trim();
      if (!chunk) continue;

      for (const line of chunk.split("\n")) {
        if (!line) continue;
        const event = JSON.parse(line);

        if (event.type === "node:start") {
          console.log("▶️ Node started:", event.node);
        } else if (event.type === "node:end") {
          console.log("✅ Node ended:", event.node);
        } else if (event.type === "final") {
          console.log("🎉 Final output:", event.data);
          fullMessage += event.data;
          fullMessage = fullMessage.replace(/<a\s+name=['"]?[^'">]+['"]?\s*><\/a>/gi, "");
          setData(fullMessage);
        }
      }
    }
  }
  return (
    <main>
      <header className="flex justify-end items-center p-4 gap-4 h-16">
        <SignedOut>
          <SignInButton />
          <SignUpButton>
            <button className="bg-[#6c47ff] text-white rounded-full font-medium text-sm sm:text-base h-10 sm:h-12 px-4 sm:px-5 cursor-pointer">
              Sign Up
            </button>
          </SignUpButton>
        </SignedOut>
        <SignedIn>
          <UserButton />
        </SignedIn>
      </header>
      <section className="p-6">
        <input type="text" ref={ref} className="input" />
        <button className="btn btn-accent rounded-2xl" onClick={onClick}>
          chat
        </button>
      </section>
      <section className="blog-content p-6">
        {" "}
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
            rehypePlugins={[
    rehypeHighlight,
    rehypeSlug, // generate ids for headings
    [rehypeAutolinkHeadings, { behavior: "append" }],
  ]}
        >
          {data}
        </ReactMarkdown>
      </section>
    </main>
  );
}
