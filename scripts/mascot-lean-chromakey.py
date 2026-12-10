# 趴姿视频（即梦 960×960 绿幕）→ 网页用的上下叠放透明 MP4：上半是颜色，下半是透明度。
# 用法：python3 scripts/mascot-lean-chromakey.py <视频所在目录> <输出目录>
# 目录里按编号放 v8014.mp4 这样的文件，对应关系见 CLIPS。帧直接管道给 ffmpeg，不落中间图片。
# 即梦的视频是 24 帧，但容器标的时基会让 ffmpeg 默认补成 60 帧，必须用 passthrough 取原始帧，否则会被放慢 2.5 倍。
import os, sys, subprocess, numpy as np
from PIL import Image
FF = os.environ.get('FFMPEG', 'ffmpeg')  # 可用环境变量 FFMPEG 指定 ffmpeg 路径
ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else None
CLIPS = {'idle': '8014', 'talk': '5939', 'point': '9295', 'surprise': '9627', 'poke': '3853', 'sleep': '4686',
         'look': '2476', 'hum': '3383', 'wink': '9960', 'sigh': '8629', 'yawn': '2173', 'wave': '4661', 'cheer': '8788'}
LINE = 724          # 横线上沿：她的手臂搭在这里，线和线下的身体都裁掉
BOTTOM = 848        # 画布下沿：只有指路时伸到线下的手会用到
REACH_X = 292       # 指路时线下只保留这条竖线左边（手），右边是身体
W, H = 360, 318     # 输出画布（源 960×848 等比缩小）
src, dst = sys.argv[1], sys.argv[2]
for name, vid in CLIPS.items():
    if ONLY and name not in ONLY: continue
    raw = subprocess.run([FF, '-loglevel', 'error', '-i', f'{src}/v{vid}.mp4', '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
    frames = np.frombuffer(raw, np.uint8).reshape(-1, 960, 960, 3)
    # 有的片子镜头会跟着人物上下晃（横线跟着动）：按画面两侧横线的位置逐帧上下平移，把横线拉回首帧的高度
    def line_y(f):
        ys = [600 + int(f[600:900, x].astype(int).sum(1).argmin()) for x in (5, 30, 930, 955)]
        return float(np.median(ys)) if max(ys) - min(ys) <= 6 else None
    base, last, shifts = next((y for y in map(line_y, frames[:12]) if y is not None), None), 0, []
    for f in frames:
        y = line_y(f)
        if base is not None and y is not None: last = int(round(y - base))
        shifts.append(last)
    if any(shifts): print(name, '横线偏移', min(shifts), '～', max(shifts), 'px，已逐帧拉回')
    out = f'{dst}/tiaoge-lean-{name}.mp4'
    enc = subprocess.Popen([FF, '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H * 2}', '-framerate', '24', '-i', '-',
                            '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-preset', 'slow', '-tune', 'animation', '-movflags', '+faststart', '-an', out], stdin=subprocess.PIPE)
    for frame, dy in zip(frames, shifts):
        if dy > 0: frame = np.concatenate([frame[dy:], np.repeat(frame[-1:], dy, 0)])
        elif dy < 0: frame = np.concatenate([np.repeat(frame[:1], -dy, 0), frame[:dy]])
        a = frame[:BOTTOM].astype(np.float32)
        r, g, b = a[..., 0], a[..., 1], a[..., 2]
        alpha = 1 - np.clip((g - np.maximum(r, b) - 28) / 62, 0, 1)
        g = np.minimum(g, np.maximum(r, b) + 8)
        alpha[LINE:, REACH_X if name == 'point' else 0:] = 0
        if name == 'point':
            # 横线那几行：只在手指穿过的列保留（线下方紧挨着有手的列），其余是线本身，去掉
            band = alpha[LINE:LINE + 26, :REACH_X]
            band[:, alpha[LINE + 28:LINE + 40, :REACH_X].max(0) < .5] = 0
        rgb = np.dstack([r, g, b]) * alpha[..., None] + np.array([32, 27, 23]) * (1 - alpha[..., None])
        top = Image.fromarray(rgb.clip(0, 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)
        bot = Image.fromarray((alpha * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS).convert('RGB')
        stacked = Image.new('RGB', (W, H * 2)); stacked.paste(top, (0, 0)); stacked.paste(bot, (0, H))
        enc.stdin.write(stacked.tobytes())
    enc.stdin.close(); enc.wait()
    print(name, len(frames), 'frames', os.path.getsize(out) // 1024, 'KB')
