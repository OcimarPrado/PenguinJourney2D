import { Capacitor } from "@capacitor/core";
import {
  AdMob,
  BannerAdSize,
  BannerAdPosition,
  BannerAdPluginEvents
} from "@capacitor-community/admob";

const TEST_ADS = true;

const AD_IDS = {
  banner: "ca-app-pub-3940256099942544/9214589741",
  interstitial: "ca-app-pub-3940256099942544/1033173712",
  rewarded: "ca-app-pub-3940256099942544/5224354917"
};

let initialized = false;
let consentGranted = false;
let bannerVisible = false;
let bannerListener = null;
let interstitialReady = false;
let rewardedReady = false;

function isNative() {
  return Capacitor.isNativePlatform();
}

async function prepareInterstitial() {
  if (!initialized || interstitialReady) return;

  try {
    await AdMob.prepareInterstitial({
      adId: AD_IDS.interstitial,
      isTesting: TEST_ADS
    });
    interstitialReady = true;
  } catch (error) {
    interstitialReady = false;
    console.warn("[AdMob] Intersticial indisponível:", error);
  }
}

async function prepareRewarded() {
  if (!initialized || rewardedReady) return;

  try {
    await AdMob.prepareRewardVideoAd({
      adId: AD_IDS.rewarded,
      isTesting: TEST_ADS
    });
    rewardedReady = true;
  } catch (error) {
    rewardedReady = false;
    console.warn("[AdMob] Premiado indisponível:", error);
  }
}

async function initialize() {
  if (!isNative() || initialized) return false;

  try {
    const consentInfo = await AdMob.requestConsentInfo();

    let canRequestAds = consentInfo.canRequestAds;

    if (!canRequestAds && consentInfo.isConsentFormAvailable) {
      const updatedInfo = await AdMob.showConsentForm();
      canRequestAds = updatedInfo.canRequestAds;
    }

    if (!canRequestAds) {
      console.info("[AdMob] Consentimento ainda não permite anúncios.");
      return false;
    }

    consentGranted = true;

    await AdMob.initialize({
      initializeForTesting: TEST_ADS
    });

    initialized = true;

    await Promise.all([
      prepareInterstitial(),
      prepareRewarded()
    ]);

    return true;
  } catch (error) {
    console.warn("[AdMob] Inicialização não concluída:", error);
    return false;
  }
}

async function showBanner() {
  if (!initialized || !consentGranted || bannerVisible) return;

  try {
    if (!bannerListener) {
      bannerListener = await AdMob.addListener(
        BannerAdPluginEvents.SizeChanged,
        (size) => {
          document.documentElement.style.setProperty(
            "--ad-banner-height",
            `${size.height || 0}px`
          );
        }
      );
    }

    await AdMob.showBanner({
      adId: AD_IDS.banner,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.TOP_CENTER,
      margin: 0,
      isTesting: TEST_ADS
    });

    bannerVisible = true;
  } catch (error) {
    console.warn("[AdMob] Banner indisponível:", error);
  }
}

async function hideBanner() {
  if (!initialized || !bannerVisible) return;

  try {
    await AdMob.hideBanner();
  } catch (error) {
    console.warn("[AdMob] Não foi possível ocultar o banner:", error);
  } finally {
    bannerVisible = false;
    document.documentElement.style.setProperty("--ad-banner-height", "0px");
  }
}

async function showRewardedContinue(onReward) {
  let rewarded = false;

  try {
    if (!initialized || !consentGranted) {
      throw new Error("AdMob não está disponível.");
    }

    if (!rewardedReady) {
      await prepareRewarded();
    }

    if (!rewardedReady) {
      throw new Error("Vídeo premiado não carregado.");
    }

    rewardedReady = false;

    await AdMob.showRewardVideoAd();

    // A Promise só resolve quando o SDK confirma a recompensa.
    rewarded = true;
  } catch (error) {
    console.warn("[AdMob] Recompensa não concluída:", error);
  } finally {
    if (typeof onReward === "function") {
      onReward(rewarded);
    }

    prepareRewarded();
  }
}

async function showInterstitialBetweenLevels(completedLevelId, onComplete) {
  const finish = () => {
    if (typeof onComplete === "function") onComplete();
  };

  if (completedLevelId !== 5 && completedLevelId !== 10) {
    finish();
    return;
  }

  if (!initialized || !consentGranted || !interstitialReady) {
    finish();
    return;
  }

  interstitialReady = false;

  try {
    await AdMob.showInterstitial({
      adId: AD_IDS.interstitial
    });
  } catch (error) {
    console.warn("[AdMob] Intersticial não exibido:", error);
  } finally {
    finish();
    prepareInterstitial();
  }
}

window.PenguinAdMob = {
  initialize,
  showBanner,
  hideBanner,
  showRewardedContinue,
  showInterstitialBetweenLevels,
  isNative
};
