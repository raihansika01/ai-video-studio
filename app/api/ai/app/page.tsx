"use client";

import React, { useState } from "react";
import { Client } from "@gradio/client";
import {
  Video,
  Image as ImageIcon,
  UserCheck,
  Film,
  Sparkles,
  Download,
  Loader2,
  AlertCircle,
} from "lucide-react";

type VideoMode =
  | "text-to-video"
  | "image-to-video"
  | "talking-avatar"
  | "story-reel";

interface StoryScene {
  narration: string;
  imagePrompt: string;
}

export default function AIVideoStudio() {
  const [mode, setMode] = useState<VideoMode>("text-to-video");
  const [prompt, setPrompt] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [ext, setExt] = useState<"mp4" | "webm">("mp4");
  const [scenes, setScenes] = useState<StoryScene[]>([]);
  const [loading, setLoading] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);

  const enhancePrompt = async () => {
    if (!prompt.trim()) return;
    setEnhancing(true);
    setError(null);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, mode, action: "enhance" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPrompt(data.enhanced);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not improve text.");
    } finally {
      setEnhancing(false);
    }
  };

  const buildBrowserReel = async (storyScenes: StoryScene[]) => {
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 1280;
    const ctx = canvas.getContext("2d")!;

    const loadedImages: HTMLImageElement[] = [];
    for (let i = 0; i < storyScenes.length; i++) {
      setStatus(`Making image ${i + 1} of ${storyScenes.length}...`);
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(
        storyScenes[i].imagePrompt
      )}?width=720&height=1280&nologo=true&seed=${Date.now() + i}`;

      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error(`Image ${i + 1} failed to load.`));
        img.src = url;
      });
      loadedImages.push(img);
    }

    setStatus("Making your story video...");
    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);

    const finished = new Promise<string>((resolve) => {
      recorder.onstop = () =>
        resolve(URL.createObjectURL(new Blob(chunks, { type: "video/webm" })));
    });

    recorder.start();

    for (let i = 0; i < storyScenes.length; i++) {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(
          new SpeechSynthesisUtterance(storyScenes[i].narration)
        );
      }

      for (let f = 0; f < 105; f++) {
        const zoom = 1 + (f / 105) * 0.08;
        const w = canvas.width * zoom;
        const h = canvas.height * zoom;
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(
          loadedImages[i],
          (canvas.width - w) / 2,
          (canvas.height - h) / 2,
          w,
          h
        );

        ctx.fillStyle = "rgba(0,0,0,0.7)";
        ctx.fillRect(36, 980, 648, 170);
        ctx.fillStyle = "#fff";
        ctx.font = "bold 28px sans-serif";
        ctx.textAlign = "center";

        const words = storyScenes[i].narration.split(" ");
        let line = "";
        let y = 1035;
        for (const word of words) {
          const test = `${line}${word} `;
          if (ctx.measureText(test).width > 590) {
            ctx.fillText(line.trim(), 360, y);
            line = `${word} `;
            y += 38;
          } else {
            line = test;
          }
        }
        ctx.fillText(line.trim(), 360, y);
        await new Promise((r) => setTimeout(r, 33));
      }
    }

    recorder.stop();
    return finished;
  };

  const generateVideo = async () => {
    setLoading(true);
    setError(null);
    setVideoUrl(null);
    setScenes([]);

    try {
      if (mode === "text-to-video") {
        if (!prompt.trim()) throw new Error("Please type what video you want.");
        setStatus("Making video from text (about 20–50 seconds)...");
        const client = await Client.connect("Lightricks/ltx-video-distilled");
        const res: any = await client.predict("/text_to_video", {
          prompt,
          negative_prompt: "blurry, distorted, low quality, watermark",
          height: 512,
          width: 768,
          num_frames: 49,
          seed: 42,
        });
        const url = res?.data?.[0]?.video?.url || res?.data?.[0]?.url;
        if (!url) throw new Error("Free server is busy. Please try again.");
        setExt("mp4");
        setVideoUrl(url);
      } else if (mode === "image-to-video") {
        if (!imageFile) throw new Error("Please choose a picture first.");
        setStatus("Moving your picture (about 30–60 seconds)...");
        const client = await Client.connect("Lightricks/ltx-video-distilled");
        const res: any = await client.predict("/image_to_video", {
          image: imageFile,
          prompt: prompt || "Smooth movement, natural light",
          negative_prompt: "blurry, distorted, low quality",
          num_frames: 49,
          seed: 42,
        });
        const url = res?.data?.[0]?.video?.url || res?.data?.[0]?.url;
        if (!url) throw new Error("Free server is busy. Please try again.");
        setExt("mp4");
        setVideoUrl(url);
      } else if (mode === "talking-avatar") {
        if (!imageFile || !audioFile) {
          throw new Error("Please choose both a face picture and a voice file.");
        }
        setStatus("Making face talk (about 20–45 seconds)...");
        const client = await Client.connect("vinthony/SadTalker");
        const res: any = await client.predict("/test", {
          source_image: imageFile,
          driven_audio: audioFile,
          preprocess: "crop",
          still_mode: false,
          use_enhancer: false,
        });
        const url = res?.data?.[0]?.video?.url || res?.data?.[0]?.url;
        if (!url) throw new Error("Could not make talking video. Try again.");
        setExt("mp4");
        setVideoUrl(url);
      } else if (mode === "story-reel") {
        if (!prompt.trim()) throw new Error("Please type a story topic.");
        setStatus("Writing story scenes...");
        const res = await fetch("/api/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt, action: "story" }),
        });
        const data = await res.json();
        if (!res.ok || !data.scenes?.length) {
          throw new Error(data.error || "Could not write story.");
        }
        setScenes(data.scenes);
        const reelUrl = await buildBrowserReel(data.scenes);
        setExt("webm");
        setVideoUrl(reelUrl);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Free server is busy right now. Wait a bit and try again."
      );
    } finally {
      setLoading(false);
      setStatus("");
    }
  };

  return (
    <main className="min-h-screen bg-neutral-950 text-white p-6 md:p-12">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="text-center space-y-1">
          <h1 className="text-3xl font-bold">Free AI Video Studio</h1>
          <p className="text-sm text-neutral-400">
            Make AI videos for free
          </p>
        </header>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 bg-neutral-900 p-1.5 rounded-xl border border-neutral-800">
          {[
            { id: "text-to-video", label: "Text to Video", Icon: Video },
            { id: "image-to-video", label: "Image to Video", Icon: ImageIcon },
            { id: "talking-avatar", label: "Talking Avatar", Icon: UserCheck },
            { id: "story-reel", label: "Story Reel", Icon: Film },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id as VideoMode)}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs md:text-sm font-medium ${
                mode === id
                  ? "bg-white text-black"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 space-y-4">
          {(mode === "image-to-video" || mode === "talking-avatar") && (
            <div>
              <label className="block text-sm font-medium text-neutral-300 mb-2">
                {mode === "talking-avatar" ? "1. Face Picture" : "Choose Picture"}
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                className="w-full text-sm text-neutral-400 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-neutral-800 file:text-white"
              />
            </div>
          )}

          {mode === "talking-avatar" && (
            <div>
              <label className="block text-sm font-medium text-neutral-300 mb-2">
                2. Voice Audio File
              </label>
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                className="w-full text-sm text-neutral-400 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-neutral-800 file:text-white"
              />
            </div>
          )}

          {mode !== "talking-avatar" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-neutral-300">
                  {mode === "story-reel" ? "Story Topic" : "Describe Your Video"}
                </label>
                {mode !== "story-reel" && (
                  <button
                    type="button"
                    onClick={enhancePrompt}
                    disabled={enhancing || !prompt.trim()}
                    className="flex items-center gap-1.5 text-xs bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 px-3 py-1.5 rounded-lg text-amber-300"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {enhancing ? "Improving..." : "Improve Idea"}
                  </button>
                )}
              </div>
              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Type what you want to see..."
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl p-3 text-sm text-white placeholder-neutral-500"
              />
            </div>
          )}

          <button
            type="button"
            onClick={generateVideo}
            disabled={loading}
            className="w-full py-3 rounded-xl bg-white text-black font-semibold text-sm hover:bg-neutral-200 disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {status || "Working..."}
              </>
            ) : (
              "Generate Video"
            )}
          </button>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-950/60 border border-red-900 text-red-300 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </section>

        {videoUrl && (
          <section className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-neutral-200">
                Your Video Is Ready
              </h2>
              <a
                href={videoUrl}
                download={`ai-video.${ext}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-lg font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </a>
            </div>
            <video
              src={videoUrl}
              controls
              autoPlay
              loop
              className="w-full rounded-xl bg-black max-h-[540px]"
            />
            {scenes.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2">
                {scenes.map((s, i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-neutral-300"
                  >
                    <strong className="text-white">Scene {i + 1}:</strong>{" "}
                    {s.narration}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
