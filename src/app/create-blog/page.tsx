"use client";
import React, { memo, useCallback, useRef, useState } from "react";
import {
  Wand2,
  RefreshCw,
  Save,
  Share,
  Download,
  Sparkles,
  Clock,
  Zap,
  Brain,
  FileText,
  Search,
  MoveLeft,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeHighlight from "rehype-highlight";
import Link from "next/link";
const NodeStatus = memo(
  ({ currentNode, isActive }: { currentNode: string; isActive: boolean }) => {
    if (!isActive || !currentNode) return null;

    const getNodeIcon = (node: string) => {
      if (
        node.toLowerCase().includes("research") ||
        node.toLowerCase().includes("search")
      ) {
        return <Search className="h-4 w-4" />;
      }
      if (
        node.toLowerCase().includes("write") ||
        node.toLowerCase().includes("content")
      ) {
        return <FileText className="h-4 w-4" />;
      }
      if (
        node.toLowerCase().includes("think") ||
        node.toLowerCase().includes("plan")
      ) {
        return <Brain className="h-4 w-4" />;
      }
      return <Sparkles className="h-4 w-4" />;
    };

    const getNodeDescription = (node: string) => {
      const nodeName = node.toLowerCase();
      if (nodeName.includes("research"))
        return "Researching topic and gathering information...";
      if (nodeName.includes("outline")) return "Creating content outline...";
      if (nodeName.includes("write")) return "Writing blog content...";
      if (nodeName.includes("review"))
        return "Reviewing and improving content...";
      if (nodeName.includes("format")) return "Formatting the final output...";
      return `Processing: ${node}...`;
    };

    return (
      <div className="flex items-center space-x-3 p-3 bg-gradient-to-r from-primary/5 to-primary/10 border border-primary/20 rounded-lg">
        <div className="flex items-center space-x-2">
          {getNodeIcon(currentNode)}
          <div className="h-2 w-2 bg-primary rounded-full animate-pulse" />
        </div>
        <div className="flex-1">
          <p className="text-sm font-medium text-primary">
            {getNodeDescription(currentNode)}
          </p>
          <p className="text-xs text-muted-foreground">Node: {currentNode}</p>
        </div>
      </div>
    );
  }
);
// Memoized streaming output component to prevent unnecessary re-renders
const StreamingOutput = memo(
  ({
    content,
    isStreaming,
    currentNode,
  }: {
    content: string;
    isStreaming: boolean;
    currentNode: string;
  }) => {
    return (
      <div className="relative">
        <div className="min-h-[300px] p-4 bg-muted/30 rounded-lg border border-border">
          {content ? (
            <div className="prose prose-sm max-w-none dark:prose-invert">
              <div className="whitespace-pre-wrap text-foreground leading-relaxed blog-content ">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  rehypePlugins={[
                    rehypeHighlight,
                    rehypeSlug, // generate ids for headings
                    [rehypeAutolinkHeadings, { behavior: "append" }],
                  ]}
                >
                  {content}
                </ReactMarkdown>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-[300px] text-muted-foreground">
              <div className="text-center">
                <Sparkles className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Your AI-generated blog post will appear here</p>
              </div>
            </div>
          )}

          {isStreaming && (
            <div className="absolute bottom-4 right-4">
              <div className="flex items-center space-x-2 bg-primary/10 text-primary px-3 py-1 rounded-full text-sm">
                <RefreshCw className="h-3 w-3 animate-spin" />
                <span>Generating...</span>
              </div>
            </div>
          )}
        </div>

        {/* Node Status Display */}
        <div className="mt-4">
          <NodeStatus currentNode={currentNode} isActive={isStreaming} />
        </div>
      </div>
    );
  }
);

StreamingOutput.displayName = "StreamingOutput";
NodeStatus.displayName = "NodeStatus";
const CreateBlog = () => {
  const [topic, setTopic] = useState("");
  const [keywords, setKeywords] = useState("");
  const [tone, setTone] = useState("professional");
  const [style, setStyle] = useState("informative");
  const [generatedContent, setGeneratedContent] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentNode, setCurrentNode] = useState("");
  const [estimatedCredits] = useState(45);
  const topicRef = useRef<HTMLTextAreaElement>(null);

  const handleGenerate = useCallback(async () => {
    if (!topic.trim() || !tone || !style) return;

    setIsGenerating(true);
    setGeneratedContent("");
    setCurrentNode("");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        body: JSON.stringify({
          message: `Topic: ${topic}\nKeywords: ${keywords}\nTone: ${tone}\nStyle: ${style}`,
        }),
        headers: { "Content-Type": "application/json" },
      });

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
          console.log(line);
          const event = JSON.parse(line);

          if (event.type === "node:start") {
            console.log("▶️ Node started:", event.node);
            setCurrentNode(event.node);
          } else if (event.type === "node:end") {
            console.log("✅ Node ended:", event.node);
            setCurrentNode("");
          } else if (event.type === "final") {
            console.log("🎉 Final output:", event.data);
            fullMessage += event.data;
            fullMessage = fullMessage.replace(
              /<a\s+name=['"]?[^'">]+['"]?\s*><\/a>/gi,
              ""
            );
            setGeneratedContent(fullMessage);
          }
        }
      }
    } catch (error) {
      console.error("Generation failed:", error);
    } finally {
      setIsGenerating(false);
      setCurrentNode("");
    }
  }, [topic, keywords, tone, style]);

  const handleRegenerate = useCallback(() => {
    handleGenerate();
  }, [handleGenerate]);

  const isFormValid = topic.trim() && tone && style;
  return (
    <div className="bg-background">
      <div className="container mx-auto px-4 py-4">
        <div className="mb-8">
          <Link href={"/"} className="btn btn-primary rounded-md btn-sm px-2 group mb-3">
            <MoveLeft className="size-4 group-hover:-translate-x-0.5 transition-transform" />{" "}
            Back
          </Link>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Create New Blog Post
          </h1>
          <p className="text-lg text-muted-foreground">
            Generate high-quality blog content with AI
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 overflow-auto h-[74vh]">
          {/* Input Section */}
          <div className="lg:col-span-1 sticky top-0">
            <div className="card card-lg border bg-base-300">
              <header className=" card-title p-6 pb-0">
                <h2 className="flex items-center space-x-2">
                  <Wand2 className="h-5 w-5 text-primary" />
                  <span>Content Settings</span>
                </h2>
              </header>
              <div className="space-y-6 card-body">
                <div className="space-y-2">
                  <label htmlFor="topic" className=" label">
                    Topic / Main Idea *
                  </label>
                  <textarea
                    id="topic"
                    ref={topicRef}
                    placeholder="e.g., Benefits of AI in healthcare, Digital marketing trends 2024"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="min-h-[100px] resize-none textarea w-full textarea-accent"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="keywords" className="label">
                    Keywords (optional)
                  </label>
                  <input
                    id="keywords"
                    placeholder="AI, machine learning, automation"
                    value={keywords}
                    onChange={(e) => setKeywords(e.target.value)}
                    className="input input-accent w-full"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <label className="label">Tone *</label>

                    <select
                      defaultValue="Pick a color"
                      className="select w-full"
                      value={tone}
                      onChange={(e) => setTone(e.target.value)}
                    >
                      <option disabled={true}>Pick a color</option>
                      <option value="professional">Professional</option>
                      <option value={"casual"}>Casual</option>
                      <option value={"friendly"}>Friendly</option>
                      <option value={"authoritative"}>Authoritative</option>
                      <option value={"conversational"}>Conversational</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label className="label">Style *</label>

                    <select
                      className="select w-full"
                      value={style}
                      onChange={(e) => setStyle(e.target.value)}
                    >
                      <option value="informative">Informative</option>
                      <option value="tutorial">Tutorial</option>
                      <option value="listicle">Listicle</option>
                      <option value="story">Story-driven</option>
                      <option value="review">Review</option>
                    </select>
                  </div>
                </div>

                <div className="border-t border-border" />

                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Zap className="h-4 w-4 text-warning" />
                    <span className="text-sm text-muted-foreground">
                      Estimated cost:
                    </span>
                  </div>
                  <div className=" badge badge-secondary text-xs font-semibold">
                    {estimatedCredits} credits
                  </div>
                </div>

                <div className="space-y-3">
                  <button
                    onClick={handleGenerate}
                    disabled={!isFormValid || isGenerating}
                    className="w-full btn btn-primary btn-sm rounded-lg"
                  >
                    {isGenerating ? (
                      <>
                        <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                        Generating...
                      </>
                    ) : (
                      <>
                        <Sparkles className="mr-2 h-4 w-4" />
                        Generate Blog Post
                      </>
                    )}
                  </button>

                  {generatedContent && (
                    <button
                      onClick={handleRegenerate}
                      disabled={isGenerating}
                      className="btn btn-outline rounded-lg btn-sm"
                    >
                      <RefreshCw className="mr-2 h-4 w-4" />
                      Regenerate
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Output Section */}
          <div className="lg:col-span-2 overflow-auto scrollbar relative">
            <div className="card">
              <div className="card-title">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center space-x-2">
                    <Clock className="h-5 w-5 text-primary" />
                    <span>Generated Content</span>
                  </h2>

                  {generatedContent && !isGenerating && (
                    <div className="flex items-center space-x-2 sticky top-0">
                      <button className="btn btn-outline rounded-lg btn-sm">
                        <Save className="mr-2 h-4 w-4" />
                        Save
                      </button>
                      <button className="btn btn-outline rounded-lg btn-sm">
                        <Share className="mr-2 h-4 w-4" />
                        Share
                      </button>
                      <button className="btn btn-outline rounded-lg btn-sm">
                        <Download className="mr-2 h-4 w-4" />
                        Export
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <div className="card-body p-0 pt-4">
                <StreamingOutput
                  content={generatedContent}
                  isStreaming={isGenerating}
                  currentNode={currentNode}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateBlog;
