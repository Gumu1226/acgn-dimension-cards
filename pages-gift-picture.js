---
permalink: /src/game/gift-picture.js
---
{% comment %}成卡来自 raw.githubusercontent.com，绘制分享图前先启用匿名跨域加载。{% endcomment %}
{% capture source %}{% include_relative src/game/gift-picture.js %}{% endcapture %}
{{ source | replace_first: 'image.src=await resolvePrint', 'image.crossOrigin = "anonymous"; image.src=await resolvePrint' }}
