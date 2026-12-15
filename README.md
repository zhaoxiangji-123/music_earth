赵相机的核战音乐地球

这是一颗能在浏览器里拖动的地球，也是一场从音乐到核战的交互演出。

这是一个用 Three.js 写的 3D 地球项目：36 座首都、真实太阳光照、晨昏线、极光、海洋与海岸特效，夜面有城市灯光，轨道上有卫星与载人返回舱，天空有飞机、海上有货轮。每个首都有信息卡、旗帜、照片和代表音乐；音乐随镜头距离交叉淡出，像给地球配了声音。
## 截图 / Picture

![默认视图](preview/1-默认视图.png)

![海岸浪花](preview/2-海岸浪花.png)
按下底部的「核战爆发」后，画面转入一套完整的核战推演：七个核武国家的导弹从发射场升空，洲际导弹群、死手系统、太空轨道炮依次登场，全球人口实时下降，战报滚动，破败照片幻灯、警报与战时配乐接管声音，直到 3:43 地球在轨道炮下裂成焦黑残骸。
![导弹释放](7-核战-导弹轨迹.png)
![灭亡death](8-核战-文明走向灭亡.png)
Windows 免安装：双击 启动.cmd，自动找 Python；找不到会问你要不要下载便携版。
离线可用：除首次准备环境外不需要联网，不依赖 CDN。
可自检：自检.cmd 跑多套结构与数值检查；准备环境.cmd 处理缺失依赖。
技术栈：原生 HTML / CSS / JS + 本地 Three.js + GLSL；Python 只用来起一个支持 HTTP Range 的本地静态服务器。
代码以 MIT 许可发布（见 LICENSE）；音乐、照片与贴图素材可能涉及各自版权，请用于学习与演示，商用或再分发前请确认授权。

English
A 3D Earth you can spin in a browser — and an interactive drama that goes from music to nuclear war.

Built with Three.js, it renders 36 world capitals with real sun lighting, a day/night terminator, auroras, animated oceans and coastlines, city lights on the night side, satellites and crewed capsules in orbit, aircraft, cargo ships, and more. Each capital has an info card, flag, photo and its own soundtrack; music crossfades with camera distance as you travel around the globe.

Press Nuclear War and the scene turns into a full simulation: seven nuclear powers launch missiles from their sites, then ICBM swarms, the Dead Hand system and an orbital cannon take over. Global population drops in real time, a war log scrolls, ruins slideshows and wartime audio replace the music — until the Earth cracks apart at 3:43.

Zero install on Windows: double-click 启动.cmd; it finds Python or offers a portable download.
Offline: no CDN, no network needed once the environment is ready.
Self-checking: 自检.cmd runs structural and numeric checks; 准备环境.cmd repairs missing dependencies.
Stack: vanilla HTML / CSS / JS + a local Three.js build + GLSL; Python only serves the local files over a static server with HTTP Range support.
Code is released under the MIT License (see LICENSE). Music, photos and textures may be subject to their own copyrights; use for learning and demonstration, and verify licenses before commercial use or redistribution.

