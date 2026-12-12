---
permalink: /src/data/pilot-art.js
---
{% comment %}Pages 保留站内 ?pool=pilot 和原存档。按发布提交读取仓库中的原尺寸成卡。{% endcomment %}
{% capture base %}https://raw.githubusercontent.com/{{ site.github.repository_nwo }}/{{ site.github.build_revision | default: 'main' }}/assets/card-prints/{% endcapture %}
{% capture source %}{% include_relative src/data/pilot-art.js %}{% endcapture %}
{{ source | replace_first: './assets/card-prints/', base }}
