import { Composition, Folder } from "remotion";
import { FPS, totalFrames } from "./Explainer";
import { Anthem, anthemScenes } from "./videos/Anthem";
import { Beatmakers, beatmakerScenes } from "./videos/Beatmakers";
import { Studios, studioScenes } from "./videos/Studios";

// Vertical 9:16 for TikTok, Reels, Shorts and WhatsApp Status. Length follows the voiceover.
export const RemotionRoot: React.FC = () => {
  return (
    <Folder name="Explainers">
      <Composition id="SoundzRoot-01-Anthem" component={Anthem} width={1080} height={1920} fps={FPS} durationInFrames={totalFrames(anthemScenes)} />
      <Composition id="SoundzRoot-02-Beatmakers" component={Beatmakers} width={1080} height={1920} fps={FPS} durationInFrames={totalFrames(beatmakerScenes)} />
      <Composition id="SoundzRoot-03-Studios" component={Studios} width={1080} height={1920} fps={FPS} durationInFrames={totalFrames(studioScenes)} />
    </Folder>
  );
};
