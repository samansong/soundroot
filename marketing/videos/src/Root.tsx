import { Composition, Folder } from "remotion";
import { BrandStills } from "./BrandStills";
import { FPS, totalFrames } from "./Explainer";
import { Anthem, anthemScenes } from "./videos/Anthem";
import { Beatmakers, beatmakerScenes } from "./videos/Beatmakers";
import { Studios, studioScenes } from "./videos/Studios";
import { BeatToMaster, beatToMasterScenes } from "./videos/BeatToMaster";
import { OpenToOffers, offersScenes } from "./videos/OpenToOffers";
import { ExactSecond, exactSecondScenes } from "./videos/ExactSecond";
import { Licences, licenceScenes } from "./videos/Licences";
import { Deposits, depositScenes } from "./videos/Deposits";
import { Protected, protectedScenes } from "./videos/Protected";
import { TUT_FPS } from "./tutorials/Tutorial";
import { PayoutsTutorial, payoutFrames } from "./tutorials/Payouts";
import { UploadTutorial, uploadFrames } from "./tutorials/Upload";
import { HostTutorial, hostFrames } from "./tutorials/Host";
import { EnterTutorial, enterFrames } from "./tutorials/Enter";

// Vertical 9:16 for TikTok, Reels, Shorts and WhatsApp Status. Length follows the voiceover.
export const RemotionRoot: React.FC = () => {
  return (
    <>
    <BrandStills />
    <Folder name="Explainers">
      <Composition id="SoundzRoot-01-Anthem" component={Anthem} width={1080} height={1920} fps={FPS} durationInFrames={totalFrames(anthemScenes)} />
      <Composition id="SoundzRoot-02-Beatmakers" component={Beatmakers} width={1080} height={1920} fps={FPS} durationInFrames={totalFrames(beatmakerScenes)} />
      <Composition id="SoundzRoot-03-Studios" component={Studios} width={1080} height={1920} fps={FPS} durationInFrames={totalFrames(studioScenes)} />
      <Composition id="SoundzRoot-04-BeatToMaster" component={BeatToMaster} width={1080} height={1920} fps={FPS} durationInFrames={totalFrames(beatToMasterScenes)} />
      <Composition id="SoundzRoot-05-OpenToOffers" component={OpenToOffers} width={1080} height={1920} fps={FPS} durationInFrames={totalFrames(offersScenes)} />
      <Composition id="SoundzRoot-06-ExactSecond" component={ExactSecond} width={1080} height={1920} fps={FPS} durationInFrames={totalFrames(exactSecondScenes)} />
      <Composition id="SoundzRoot-07-Licences" component={Licences} width={1080} height={1920} fps={FPS} durationInFrames={totalFrames(licenceScenes)} />
      <Composition id="SoundzRoot-08-Deposits" component={Deposits} width={1080} height={1920} fps={FPS} durationInFrames={totalFrames(depositScenes)} />
      <Composition id="SoundzRoot-09-Protected" component={Protected} width={1080} height={1920} fps={FPS} durationInFrames={totalFrames(protectedScenes)} />
    </Folder>
    <Folder name="Tutorials">
      <Composition id="Tutorial-01-Payouts" component={PayoutsTutorial} width={1920} height={1080} fps={TUT_FPS} durationInFrames={payoutFrames} />
      <Composition id="Tutorial-02-Upload" component={UploadTutorial} width={1920} height={1080} fps={TUT_FPS} durationInFrames={uploadFrames} />
      <Composition id="Tutorial-03-Host-a-challenge" component={HostTutorial} width={1920} height={1080} fps={TUT_FPS} durationInFrames={hostFrames} />
      <Composition id="Tutorial-04-Enter-a-challenge" component={EnterTutorial} width={1920} height={1080} fps={TUT_FPS} durationInFrames={enterFrames} />
    </Folder>
    </>
  );
};
