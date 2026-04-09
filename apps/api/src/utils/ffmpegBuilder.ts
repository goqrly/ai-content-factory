const escapeSubtitlePath = (input: string) => input.replace(/\\/g, "/").replace(/:/g, "\\:");

export interface RenderClip {
  path: string;
  durationSeconds: number;
}

export const buildRenderArgs = (
  clips: RenderClip[],
  audioPath: string,
  outputPath: string,
  transitionSeconds = 0.5
) => {
  const firstClip = clips[0];
  if (!firstClip) {
    throw new Error("At least one clip is required to build the render command");
  }

  const args = clips.flatMap((clip) => ["-i", clip.path]);
  args.push("-i", audioPath);

  const filters: string[] = [];
  const sourceDurations = clips.map((clip, index) =>
    index < clips.length - 1 ? clip.durationSeconds + transitionSeconds : clip.durationSeconds
  );

  for (let index = 0; index < clips.length; index += 1) {
    const duration = sourceDurations[index] ?? clips[index]?.durationSeconds ?? firstClip.durationSeconds;
    filters.push(
      `[${index}:v]trim=duration=${duration.toFixed(3)},setpts=PTS-STARTPTS,scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30,format=yuv420p[v${index}]`
    );
  }

  let previousLabel = "v0";
  let offset = firstClip.durationSeconds;

  for (let index = 1; index < clips.length; index += 1) {
    const outputLabel = `x${index}`;
    filters.push(
      `[${previousLabel}][v${index}]xfade=transition=fade:duration=${transitionSeconds}:offset=${Math.max(
        offset,
        transitionSeconds
      ).toFixed(3)}[${outputLabel}]`
    );
    previousLabel = outputLabel;
    offset += clips[index]?.durationSeconds ?? firstClip.durationSeconds;
  }

  args.push(
    "-filter_complex",
    filters.join(";"),
    "-map",
    `[${previousLabel}]`,
    "-map",
    `${clips.length}:a`,
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "20",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-shortest",
    "-movflags",
    "+faststart",
    outputPath
  );

  return args;
};

export const buildSubtitleBurnArgs = (inputVideo: string, subtitlesPath: string, outputPath: string) => [
  "-i",
  inputVideo,
  "-vf",
  `subtitles='${escapeSubtitlePath(subtitlesPath)}':force_style='FontName=Arial,FontSize=22,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=3,Outline=2,Shadow=0,MarginV=40,Alignment=2'`,
  "-c:v",
  "libx264",
  "-preset",
  "medium",
  "-crf",
  "20",
  "-c:a",
  "copy",
  "-movflags",
  "+faststart",
  outputPath
];
