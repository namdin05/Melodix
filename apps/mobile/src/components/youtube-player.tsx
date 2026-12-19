import { forwardRef, useImperativeHandle, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { colors } from "@/lib/theme";
import { config } from "@/lib/config";

export interface YouTubePlayerHandle {
  play(): void;
  pause(): void;
  seek(seconds: number): void;
}

interface Props {
  videoId: string;
  onTime?(seconds: number, playing: boolean): void;
  onStateChange?(state: number): void;
  onError?(code: number): void;
}

// The official IFrame Player API inside a WebView. The page is given the web app's origin
// as base URL so YouTube receives a valid referrer (embeds without one are refused).
const html = (videoId: string) => `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body,#p{margin:0;height:100%;width:100%;background:#1c1d3a;overflow:hidden}</style></head>
<body><div id="p"></div><script>
var player;
function post(m){window.ReactNativeWebView.postMessage(JSON.stringify(m))}
function onYouTubeIframeAPIReady(){
  player=new YT.Player('p',{videoId:${JSON.stringify(videoId)},host:'https://www.youtube-nocookie.com',
    playerVars:{playsinline:1,rel:0,modestbranding:1,iv_load_policy:3},
    events:{onReady:function(){post({type:'ready'})},
      onStateChange:function(e){post({type:'state',state:e.data})},
      onError:function(e){post({type:'error',code:e.data})}}});
  setInterval(function(){ if(player&&player.getCurrentTime){ post({type:'time',seconds:player.getCurrentTime(),playing:player.getPlayerState()===1}) } },250);
}
</script><script src="https://www.youtube.com/iframe_api"></script></body></html>`;

export const YouTubePlayer = forwardRef<YouTubePlayerHandle, Props>(function YouTubePlayer({ videoId, onTime, onStateChange, onError }, ref) {
  // WebView's default generic (undefined) collapses its props to never under TS 6; use object.
  const web = useRef<WebView<object>>(null);
  const run = (js: string) => web.current?.injectJavaScript(`try{${js}}catch(e){};true;`);
  useImperativeHandle(ref, () => ({
    play: () => run("player.playVideo()"),
    pause: () => run("player.pauseVideo()"),
    seek: (s) => run(`player.seekTo(${Number(s)},true)`)
  }), []);

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const m = JSON.parse(event.nativeEvent.data) as { type: string; seconds?: number; playing?: boolean; state?: number; code?: number };
      if (m.type === "time") onTime?.(m.seconds ?? 0, Boolean(m.playing));
      if (m.type === "state") onStateChange?.(m.state ?? -1);
      if (m.type === "error") onError?.(m.code ?? 0);
    } catch {
      // Ignore messages that are not ours.
    }
  };

  return <View style={s.frame}>
    <WebView<object>
      key={videoId}
      ref={web}
      source={{ html: html(videoId), baseUrl: config.webUrl }}
      onMessage={onMessage}
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      allowsFullscreenVideo
      javaScriptEnabled
      style={s.web}
    />
  </View>;
});

const s = StyleSheet.create({
  frame: { width: "100%", aspectRatio: 16 / 9, backgroundColor: colors.stage, borderRadius: 16, overflow: "hidden" },
  web: { flex: 1, backgroundColor: colors.stage }
});
