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
import {
  Sparkles,
  Zap,
  TrendingUp,
  ArrowRight,
  FileText,
  Users,
  BarChart3,
  Wand2,
  Brain,
  Target,
  Rocket,
  Edit3,
} from "lucide-react";
import Link from "next/link";
const recentDrafts = [
  {
    id: 1,
    title: "The Future of AI in Healthcare",
    date: "2 hours ago",
    status: "Draft",
    credits: 45,
    type: "Blog Post",
    excerpt:
      "Exploring how artificial intelligence is revolutionizing medical diagnosis...",
  },
  {
    id: 2,
    title: "Launching Your SaaS Product",
    date: "1 day ago",
    status: "Published",
    credits: 38,
    type: "Marketing Copy",
    excerpt:
      "A complete guide to successfully launching your software as a service...",
  },
  {
    id: 3,
    title: "10 Social Media Trends for 2024",
    date: "3 days ago",
    status: "Draft",
    credits: 32,
    type: "Social Media",
    excerpt:
      "Stay ahead of the curve with these emerging social media strategies...",
  },
];

const quickStats = [
  {
    label: "Content Created",
    value: "127",
    icon: FileText,
    change: "+12%",
    color: "text-primary",
  },
  {
    label: "Credits Used",
    value: "2,450",
    icon: Zap,
    change: "+8%",
    color: "text-warning",
  },
  {
    label: "Published",
    value: "89",
    icon: BarChart3,
    change: "+15%",
    color: "text-success",
  },
  {
    label: "Avg. Quality",
    value: "94%",
    icon: Target,
    change: "+3%",
    color: "text-info",
  },
];

const features = [
  {
    icon: Brain,
    title: "AI-Powered Writing",
    description: "Advanced AI that understands context and tone",
  },
  {
    icon: Wand2,
    title: "Multiple Formats",
    description: "Blog posts, emails, social content, and more",
  },
  {
    icon: Edit3,
    title: "Real-time Editing",
    description: "Refine and perfect your content instantly",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen">
      <div className="container mx-auto px-4 py-8">
        {/* Hero Section with Modern Design */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-hero p-8 md:p-12 mb-12 animate-fade-in glass-card">
          <div className="absolute inset-0 bg-gradient-to-r from-primary/20 via-transparent to-secondary/20" />
          <div className="relative z-10">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
              <div className="space-y-6">
                <div className="inline-flex items-center space-x-2 bg-primary/10 backdrop-blur-sm rounded-full px-4 py-2 border border-primary/20">
                  <Sparkles className="h-4 w-4 text-primary animate-pulse-glow" />
                  <span className="text-sm font-medium text-primary">
                    AI Content Generation
                  </span>
                </div>

                <div className="space-y-4">
                  <h1 className="text-4xl md:text-6xl font-bold leading-tight">
                    Create Amazing
                    <span className="gradient-text block">Content with AI</span>
                  </h1>
                  <p className="text-xl text-muted-foreground max-w-2xl">
                    Transform your ideas into high-quality blog posts, marketing
                    copy, and social content in seconds. Let AI do the heavy
                    lifting while you focus on strategy.
                  </p>
                </div>

                <div className="flex items-center space-x-4">
                  <button className="h-14 px-8  hover:shadow-glow transition-all duration-300 group btn btn-primary rounded-2xl">
                    <Link
                      href="/create-blog"
                      className="flex items-center space-x-2"
                    >
                      <Rocket className="h-5 w-5" />
                      <span>Start Creating</span>
                      <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                    </Link>
                  </button>

                  <div className="flex items-center space-x-2 text-sm text-muted-foreground">
                    <div className="flex -space-x-2">
                      <div className="h-8 w-8 rounded-full bg-primary/20 border border-primary/30" />
                      <div className="h-8 w-8 rounded-full bg-secondary/20 border border-secondary/30" />
                      <div className="h-8 w-8 rounded-full bg-accent/20 border border-accent/30" />
                    </div>
                    <span>Join 10,000+ creators</span>
                  </div>
                </div>
              </div>

              {/* Floating feature cards */}
              <div className="hidden lg:block relative">
                <div className="space-y-4">
                  {features.map((feature, index) => (
                    <div
                      key={index}
                      className="glass-card p-4 rounded-2xl animate-scale-in floating-animation border-primary border"
                      style={{ animationDelay: `${index * 0.2}s` }}
                    >
                      <div className="flex items-center space-x-3">
                        <div className="h-10 w-10 rounded-xl bg-gradient-primary flex items-center justify-center">
                          <feature.icon className="h-5 w-5 text-primary-foreground" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-foreground">
                            {feature.title}
                          </h3>
                          <p className="text-sm text-muted-foreground">
                            {feature.description}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
          {quickStats.map((stat, index) => (
            <div className="card card-dash bg-base-100" key={index}>
              <div className="card-body">
                <div className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <h2 className="card-title">{stat.label}</h2>
                  <div
                    className={`h-10 w-10 rounded-xl bg-gradient-primary flex items-center justify-center group-hover:scale-110 transition-transform`}
                  >
                    <stat.icon className={`h-5 w-5 ${stat.color}`} />
                  </div>
                </div>
                <div className="card-actions">
                  <div className="text-3xl font-bold text-foreground mb-1">
                    {stat.value}
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="badge badge-soft badge-primary text-xs">
                      <TrendingUp className="h-3 w-3 mr-1" />
                      {stat.change}
                    </div>
                    <span className="text-xs text-muted-foreground">
                      from last month
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Recent Drafts with Enhanced Design */}
        <div className="card card-dash bg-base-100 p-4">
          <header>
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <h2 className="text-2xl font-bold text-foreground flex items-center space-x-2">
                  <div className="h-8 w-8 rounded-lg bg-gradient-primary flex items-center justify-center">
                    <FileText className="h-4 w-4 text-primary-foreground" />
                  </div>
                  <span>Recent Drafts</span>
                </h2>
                <p className="text-base">
                  Your latest AI-generated masterpieces
                </p>
              </div>
              <button className="hover:bg-primary/10 hover:border-primary/30 transition-colors btn-outline btn rounded-xl flex">
                View All
                <ArrowRight className="ml-2 h-4 w-4" />
              </button>
            </div>
          </header>
          <div className="card-body">
            <div className="space-y-6">
              {recentDrafts.map((draft, index) => (
                <div
                  key={draft.id}
                  className="group p-6 border border-border/50 rounded-2xl hover:bg-gradient-hero hover:border-primary/30 transition-all duration-300 cursor-pointer animate-scale-in"
                  style={{ animationDelay: `${index * 0.1}s` }}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start space-x-4 flex-1">
                      <div
                        className={`h-12 w-12 rounded-xl bg-gradient-${
                          draft.status === "Published" ? "primary" : "secondary"
                        } flex items-center justify-center group-hover:scale-110 transition-transform`}
                      >
                        <FileText className="h-6 w-6 text-white" />
                      </div>

                      <div className="flex-1 space-y-2">
                        <div className="flex items-center space-x-3">
                          <h3 className="font-bold text-lg text-foreground group-hover:text-primary transition-colors">
                            {draft.title}
                          </h3>
                          <div
                            className="badge badge-soft badge-primary text-xs"
                            // variant={
                            //   draft.status === "Published"
                            //     ? "default"
                            //     : "secondary"
                            // }
                          >
                            {draft.status}
                          </div>
                          <div className="badge badge-soft badge-primary text-xs">
                            {draft.type}
                          </div>
                        </div>

                        <p className="text-muted-foreground leading-relaxed">
                          {draft.excerpt}
                        </p>

                        <div className="flex items-center space-x-4 text-sm text-muted-foreground">
                          <span>{draft.date}</span>
                          <div className="flex items-center space-x-1">
                            <Zap className="h-3 w-3 text-warning" />
                            <span>{draft.credits} credits</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <button className="opacity-0 group-hover:opacity-100 transition-opacity hover:btn-outline btn rounded-lg btn-sm flex cursor-pointer">
                      <Edit3 className="h-4 w-4 mr-2" />
                      Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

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
          fullMessage = fullMessage.replace(
            /<a\s+name=['"]?[^'">]+['"]?\s*><\/a>/gi,
            ""
          );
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
