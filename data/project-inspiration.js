// 原作者项目目录与摘要，相关开源开发资源经核验。开发资源不是原作者项目源码。
window.PROJECT_INSPIRATION = [
  {
    "slug": "multimodal-bird-id",
    "title": "「鸟迹」鸟类图像与鸣声识别系统",
    "category": "视觉与图像",
    "summary": "树莓派分别用照片和 6 秒鸟鸣识别鸟种。实拍演示中，两次都认出了云雀。",
    "tags": [
      "图像分类",
      "鸟鸣分类",
      "BirdNET",
      "MobileNetV3",
      "树莓派 5"
    ],
    "url": "https://happyzouzou.com/projects/multimodal-bird-id/",
    "evidenceType": "video",
    "demoUrl": "https://happyzouzou.com/projects/multimodal-bird-id/#demo",
    "screenshotCount": null,
    "videoSeconds": 40,
    "resource": {
      "name": "BirdNET-Analyzer",
      "url": "https://github.com/birdnet-team/BirdNET-Analyzer",
      "role": "BirdNET 鸟鸣识别与分析工具。模型权重和训练数据有各自的授权条件，需单独核对。",
      "license": "MIT"
    }
  },
  {
    "slug": "esp-mosaico-yolo11n",
    "title": "在 ESP32-S31 上离线运行 YOLO11n",
    "category": "嵌入式与物联网",
    "summary": "设备离线识别眼前的物品，用中文读出名称。微信小程序可定格画面、切换目标。",
    "tags": [
      "ESP-Mosaico",
      "ESP32-S31",
      "边缘 AI",
      "YOLO11n",
      "ESP-IDF",
      "ESP-DL"
    ],
    "url": "https://happyzouzou.com/projects/esp-mosaico-yolo11n/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "ESP-DL",
      "url": "https://github.com/espressif/esp-dl",
      "role": "乐鑫面向 ESP 芯片的边缘深度学习库，可作为 ESP32 离线推理开发资源。",
      "license": "MIT"
    }
  },
  {
    "slug": "face-recognition-lighting",
    "title": "复杂光照下的人脸识别",
    "category": "视觉与图像",
    "summary": "用 2414 张人脸照片比较四种光照处理方法，观察阴影、弱光和过曝对识别的影响。",
    "tags": [
      "人脸识别",
      "SFace",
      "ONNX Runtime",
      "CLAHE",
      "微信小程序"
    ],
    "url": "https://happyzouzou.com/projects/face-recognition-lighting/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "ONNX Runtime",
      "url": "https://github.com/microsoft/onnxruntime",
      "role": "ONNX 模型推理运行时，可用于 SFace 等模型部署。",
      "license": "MIT"
    }
  },
  {
    "slug": "threshold-segmentation",
    "title": "文档图像阈值分割对比",
    "category": "视觉与图像",
    "summary": "同一页文档加上阴影和噪声，比较三种黑白分割方法能保留多少笔画。",
    "tags": [
      "OpenCV",
      "图像分割",
      "Otsu",
      "自适应阈值",
      "DIBCO"
    ],
    "url": "https://happyzouzou.com/projects/threshold-segmentation/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "OpenCV",
      "url": "https://github.com/opencv/opencv",
      "role": "图像处理与阈值分割工具库，包含 Otsu、自适应阈值等能力。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "credit-card-fraud",
    "title": "信用卡欺诈预测",
    "category": "预测与数据分析",
    "summary": "从交易金额、余额和近期交易频次中提取线索，对比两类模型识别异常交易的表现。",
    "tags": [
      "CatBoost",
      "PyTorch",
      "表格数据",
      "特征工程",
      "Kaggle"
    ],
    "url": "https://happyzouzou.com/projects/credit-card-fraud/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "CatBoost",
      "url": "https://github.com/catboost/catboost",
      "role": "表格数据梯度提升库，可用于欺诈风险分类。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "qwen3-intrusion-detection",
    "title": "Qwen3-1.7B 网络流量入侵检测",
    "category": "网络安全",
    "summary": "让小型语言模型判断网络流量是否异常，并用观测数据解释判断依据。",
    "tags": [
      "Qwen3-1.7B",
      "LoRA",
      "NF4 量化",
      "GGUF",
      "CICIDS2017",
      "UNSW-NB15"
    ],
    "url": "https://happyzouzou.com/projects/qwen3-intrusion-detection/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "Transformers",
      "url": "https://github.com/huggingface/transformers",
      "role": "通用预训练模型与微调工具，可作为 Qwen/LoRA 工作流的开发资源，不代表该项目源码。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "esp32-smart-kitchen",
    "title": "ESP32 + 机器学习智能厨房安全监测",
    "category": "嵌入式与物联网",
    "summary": "结合烟雾、粉尘等七路信号，尝试区分炒菜油烟、火情和燃气泄漏。测试采用模拟数据。",
    "tags": [
      "ESP32-S3",
      "PyQt5",
      "PyTorch",
      "特征工程",
      "多传感器"
    ],
    "url": "https://happyzouzou.com/projects/esp32-smart-kitchen/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "ESP-IDF",
      "url": "https://github.com/espressif/esp-idf",
      "role": "ESP32-S3 官方开发框架，提供设备端固件与外设开发基础。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "esp32-home-health",
    "title": "ESP32 多模态居家健康监测",
    "category": "嵌入式与物联网",
    "summary": "设备结合姿态变化判断是否跌倒，电脑端汇总心率、血氧和环境读数作分类实验。",
    "tags": [
      "ESP32-S3",
      "MAX30102",
      "MPU6050",
      "随机森林",
      "Python 上位机"
    ],
    "url": "https://happyzouzou.com/projects/esp32-home-health/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "scikit-learn",
      "url": "https://github.com/scikit-learn/scikit-learn",
      "role": "随机森林等传统机器学习算法库，可作为传感器特征分类资源。",
      "license": "BSD-3-Clause"
    }
  },
  {
    "slug": "esp32-smart-farm",
    "title": "ESP32 智慧农场监测与智能决策",
    "category": "嵌入式与物联网",
    "summary": "把五类传感器读数画成历史曲线，再用模拟样本训练模型，判断农场是否需要通风或补光。",
    "tags": [
      "ESP32",
      "PySide6",
      "NumPy",
      "多层感知机",
      "物联网"
    ],
    "url": "https://happyzouzou.com/projects/esp32-smart-farm/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "NumPy",
      "url": "https://github.com/numpy/numpy",
      "role": "Python 数值计算基础库，适用于传感器数据处理和模型计算。",
      "license": "BSD-3-Clause"
    }
  },
  {
    "slug": "esp32-warehouse-fire",
    "title": "ESP32 智能仓库防火监测",
    "category": "嵌入式与物联网",
    "summary": "汇总温湿度、烟雾等五项数据判断火险。小程序可查看现场画面和喷淋、排风状态。",
    "tags": [
      "ESP32",
      "ESP32-CAM",
      "微信小程序",
      "多传感器融合",
      "继电器联动"
    ],
    "url": "https://happyzouzou.com/projects/esp32-warehouse-fire/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "esp32-camera",
      "url": "https://github.com/espressif/esp32-camera",
      "role": "ESP32 摄像头驱动组件，可用于 ESP32-CAM 图像采集。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "esp32-smart-pot",
    "title": "ESP32 智能盆栽环境监测",
    "category": "嵌入式与物联网",
    "summary": "每隔 1.5 秒记录盆土湿度、光照等读数，给出浇水、通风或补光建议。",
    "tags": [
      "ESP32-S3",
      "PyQt",
      "NumPy",
      "MLP 分类",
      "ADC 标定"
    ],
    "url": "https://happyzouzou.com/projects/esp32-smart-pot/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "NumPy",
      "url": "https://github.com/numpy/numpy",
      "role": "Python 数值计算基础库，可用于传感器数据处理及 MLP 输入准备。",
      "license": "BSD-3-Clause"
    }
  },
  {
    "slug": "esp32-ev-charger",
    "title": "ESP32-S3 智能充电桩监控",
    "category": "嵌入式与物联网",
    "summary": "充电桩原型支持刷卡启动和电费计量，小程序能远程查看费用并控制充电。",
    "tags": [
      "ESP32-S3",
      "RFID 刷卡",
      "PyQt5 上位机",
      "微信小程序",
      "WebSocket",
      "有限状态机"
    ],
    "url": "https://happyzouzou.com/projects/esp32-ev-charger/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "ESP-IDF",
      "url": "https://github.com/espressif/esp-idf",
      "role": "ESP32-S3 官方固件开发框架，可用于设备通信、外设与状态逻辑实现。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "stm32-tracking-gimbal",
    "title": "STM32 + OpenCV 智能追踪云台",
    "category": "嵌入式与物联网",
    "summary": "电脑比较相邻画面寻找移动物体，再控制双轴云台转向，让目标尽量留在画面中央。",
    "tags": [
      "STM32F103",
      "ESP32-CAM",
      "OpenCV",
      "PWM 舵机",
      "PIR 传感器"
    ],
    "url": "https://happyzouzou.com/projects/stm32-tracking-gimbal/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "OpenCV",
      "url": "https://github.com/opencv/opencv",
      "role": "图像处理与视觉跟踪开发库；STM32 芯片官方 HAL 见相邻水质与血氧项目。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "stm32-water-quality",
    "title": "STM32 物联网水质多参数监测",
    "category": "嵌入式与物联网",
    "summary": "同时测量酸碱度、浊度、水温和溶解性总固体，手机端可追溯各项读数。",
    "tags": [
      "STM32F103",
      "ADC + DMA",
      "ESP8266",
      "MQTT",
      "OneNET"
    ],
    "url": "https://happyzouzou.com/projects/stm32-water-quality/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "STM32F1 HAL Driver",
      "url": "https://github.com/STMicroelectronics/stm32f1xx-hal-driver",
      "role": "STM32F1 官方硬件抽象层驱动，适用于 ADC、DMA 等外设开发。",
      "license": "BSD-3-Clause"
    }
  },
  {
    "slug": "stm32-spo2-monitor",
    "title": "STM32 血氧心率检测",
    "category": "嵌入式与物联网",
    "summary": "用红光和红外信号估算心率与血氧，在电脑上绘制曲线。原型仅供教学展示。",
    "tags": [
      "STM32F103",
      "MAX30102",
      "ESP8266",
      "Python 上位机",
      "大模型接口"
    ],
    "url": "https://happyzouzou.com/projects/stm32-spo2-monitor/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "STM32F1 HAL Driver",
      "url": "https://github.com/STMicroelectronics/stm32f1xx-hal-driver",
      "role": "STM32F1 官方硬件抽象层驱动，可用于血氧监测设备固件开发。",
      "license": "BSD-3-Clause"
    }
  },
  {
    "slug": "esp32-dual-board-rover",
    "title": "双 ESP32 远程视觉巡检机器人",
    "category": "嵌入式与物联网",
    "summary": "两块开发板分管视频传输和小车运动，使用者可以看着浏览器里的实时画面接管驾驶。",
    "tags": [
      "ESP32-S3",
      "ESP32-CAM",
      "ESP-NOW",
      "超声波避障",
      "Web 控制"
    ],
    "url": "https://happyzouzou.com/projects/esp32-dual-board-rover/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "ESP-NOW",
      "url": "https://github.com/espressif/esp-now",
      "role": "乐鑫无连接 Wi-Fi 通信协议资源，适用于双板 ESP32 通信。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "raspberry-pi-vision-aid",
    "title": "树莓派视障辅助系统",
    "category": "嵌入式与物联网",
    "summary": "将街道中的车辆和行人转成语音提示，再对照图片标注，找出哪些小目标容易漏报。",
    "tags": [
      "树莓派",
      "YOLOv8n",
      "目标检测",
      "语音播报",
      "PyTorch"
    ],
    "url": "https://happyzouzou.com/projects/raspberry-pi-vision-aid/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "Ultralytics",
      "url": "https://github.com/ultralytics/ultralytics",
      "role": "YOLO 目标检测与姿态等模型工具。该项目采用 YOLOv8n，使用和再分发需留意 AGPL-3.0 条款。",
      "license": "AGPL-3.0"
    }
  },
  {
    "slug": "privacy-fall-detection",
    "title": "隐私保护型片上 AI 跌倒检测",
    "category": "嵌入式与物联网",
    "summary": "隐私模式下，摄像头只传出人体位置和骨骼关键点。树莓派据此判断跌倒，事件日志不保存画面。",
    "tags": [
      "Raspberry Pi 5",
      "Sony IMX500",
      "YOLOv8-Pose",
      "片上推理",
      "姿态估计",
      "专利申请稿"
    ],
    "url": "https://happyzouzou.com/projects/privacy-fall-detection/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "Ultralytics",
      "url": "https://github.com/ultralytics/ultralytics",
      "role": "YOLOv8-Pose 姿态估计开发资源。项目中 Sony IMX500 的具体模型运行方式仍需按设备方案核验。",
      "license": "AGPL-3.0"
    }
  },
  {
    "slug": "bird-sound-raspberry-pi",
    "title": "鸟鸣声识别与树莓派部署",
    "category": "嵌入式与物联网",
    "summary": "将鸟鸣转成频谱以训练分类模型，再把训练好的模型放到树莓派上识别录音。",
    "tags": [
      "音频分类",
      "CNN",
      "BirdSet",
      "树莓派",
      "深度学习"
    ],
    "url": "https://happyzouzou.com/projects/bird-sound-raspberry-pi/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "BirdSet",
      "url": "https://github.com/DBD-research-group/BirdSet",
      "role": "鸟鸣分类基准数据集与评测资源，适合作为该方向的数据开发参考。",
      "license": "BSD-3-Clause"
    }
  },
  {
    "slug": "r3gan-road-crack",
    "title": "R3GAN 道路裂缝图像生成",
    "category": "视觉与图像",
    "summary": "逐项改动生成模型，比较合成路面裂缝的纹理是否真实、样本是否多样。",
    "tags": [
      "GAN",
      "R3GAN",
      "CycleGAN",
      "消融实验",
      "FID / IS"
    ],
    "url": "https://happyzouzou.com/projects/r3gan-road-crack/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "PyTorch",
      "url": "https://github.com/pytorch/pytorch",
      "role": "开源深度学习训练框架，可用于 GAN 实验。R3GAN 上游仓库使用 NVIDIA Source Code License for StyleGAN3，本列表不将其标记为开源项目。",
      "license": "BSD-style"
    }
  },
  {
    "slug": "rs-llava-deployment",
    "title": "RS-LLaVA 地质灾害图像问答",
    "category": "视觉与图像",
    "summary": "用滑坡和崩塌调查图训练中文问答模型，检验它能从航拍图判断什么、哪些结论缺乏证据。",
    "tags": [
      "多模态大模型",
      "遥感",
      "LLaVA",
      "LoRA",
      "Linux 服务器",
      "模型部署"
    ],
    "url": "https://happyzouzou.com/projects/rs-llava-deployment/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "Gradio",
      "url": "https://github.com/gradio-app/gradio",
      "role": "构建和展示机器学习 Web 演示界面的开源工具。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "trackrad-mri-tracking",
    "title": "TrackRAD2025 MRI 序列目标追踪",
    "category": "视觉与图像",
    "summary": "复现连续 MRI 图像中的目标追踪实验，先在本地验证流程，再迁移到服务器训练。",
    "tags": [
      "医学图像",
      "MRI",
      "MedSAM2",
      "目标追踪",
      "服务器训练"
    ],
    "url": "https://happyzouzou.com/projects/trackrad-mri-tracking/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "MedSAM2",
      "url": "https://github.com/bowang-lab/MedSAM2",
      "role": "医学图像与视频分割模型资源，可作 MRI 序列分割/追踪相关参考。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "yolo11-road-defect",
    "title": "YOLO11 路面裂缝检测改进",
    "category": "视觉与图像",
    "summary": "针对纵向、横向和网状裂缝，在同一组训练条件下比较改进模型与四种检测器。",
    "tags": [
      "YOLO11",
      "Ultralytics",
      "目标检测",
      "消融实验",
      "RTX 5090"
    ],
    "url": "https://happyzouzou.com/projects/yolo11-road-defect/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "Ultralytics",
      "url": "https://github.com/ultralytics/ultralytics",
      "role": "YOLO11 检测与训练开发资源，许可为 AGPL-3.0。",
      "license": "AGPL-3.0"
    }
  },
  {
    "slug": "awgn-modulation",
    "title": "AWGN 信道数字调制性能仿真",
    "category": "控制与通信仿真",
    "summary": "在加性白噪声信道里模拟五种数字调制方式，用误码率衡量传输效率与抗噪能力的取舍。",
    "tags": [
      "MATLAB",
      "数字通信",
      "误码率",
      "蒙特卡洛",
      "QAM / PSK"
    ],
    "url": "https://happyzouzou.com/projects/awgn-modulation/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "CommPy",
      "url": "https://github.com/veeresht/CommPy",
      "role": "Python 数字通信仿真库，可作为 MATLAB 调制、信道和误码率实验的开源替代资源。",
      "license": "BSD-3-Clause"
    }
  },
  {
    "slug": "metro-sensor-ftc",
    "title": "地铁速度传感器故障容错控制",
    "category": "控制与通信仿真",
    "summary": "模拟地铁速度读数突然归零的情况。确认传感器故障后，控制器改用历史数据推算的车速。",
    "tags": [
      "MATLAB",
      "神经网络",
      "容错控制",
      "故障诊断",
      "PID"
    ],
    "url": "https://happyzouzou.com/projects/metro-sensor-ftc/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "python-control",
      "url": "https://github.com/python-control/python-control",
      "role": "Python 控制系统分析与设计库，可作为 MATLAB 控制仿真的开源替代资源。",
      "license": "BSD-3-Clause"
    }
  },
  {
    "slug": "metro-cooperative-energy",
    "title": "多列车协同节能运行控制",
    "category": "控制与通信仿真",
    "summary": "模拟三列地铁协调加速和制动，比较复用制动能量前后从电网取用的电量。",
    "tags": [
      "MATLAB",
      "轨道交通",
      "滚动优化",
      "再生制动",
      "仿真"
    ],
    "url": "https://happyzouzou.com/projects/metro-cooperative-energy/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "CVXPY",
      "url": "https://github.com/cvxpy/cvxpy",
      "role": "Python 凸优化建模工具，可作为 MATLAB 优化类仿真的开源替代资源。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "metro-actuator-ftc",
    "title": "多列车执行器故障容错控制",
    "category": "控制与通信仿真",
    "summary": "模拟车队中一列车的执行器部分失效，研究补偿控制能否维持编队稳定。",
    "tags": [
      "多智能体系统",
      "容错控制",
      "神经网络观测器",
      "MATLAB",
      "Python"
    ],
    "url": "https://happyzouzou.com/projects/metro-actuator-ftc/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "python-control",
      "url": "https://github.com/python-control/python-control",
      "role": "Python 控制系统分析与设计库，可支持控制建模；此仓库不含该多列车项目源码。",
      "license": "BSD-3-Clause"
    }
  },
  {
    "slug": "learning-behavior-analytics",
    "title": "在线教育学习行为分析系统",
    "category": "Web 与 AI 应用",
    "summary": "对齐视频、作业和论坛记录，从 28 名示例学员的数据中找出需要跟进的人和难学的章节。",
    "tags": [
      "Django",
      "Pandas",
      "ECharts",
      "SQLite",
      "学习投入度",
      "章节难度分析"
    ],
    "url": "https://happyzouzou.com/projects/learning-behavior-analytics/",
    "evidenceType": "screenshots",
    "demoUrl": null,
    "screenshotCount": 6,
    "videoSeconds": null,
    "resource": {
      "name": "Django",
      "url": "https://github.com/django/django",
      "role": "Python Web 框架，可用于教育数据分析系统的服务端开发。",
      "license": "BSD-3-Clause"
    }
  },
  {
    "slug": "multi-agent-tutor",
    "title": "多智能体个性化学习平台",
    "category": "Web 与 AI 应用",
    "summary": "语文、数学和英语助手分科出题、批改和讲解，根据每次作答调整下一轮练习。",
    "tags": [
      "大模型",
      "多智能体",
      "LangGraph",
      "FastAPI",
      "React",
      "知识追踪"
    ],
    "url": "https://happyzouzou.com/projects/multi-agent-tutor/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "LangGraph",
      "url": "https://github.com/langchain-ai/langgraph",
      "role": "多智能体及有状态 LLM 工作流开发框架。",
      "license": "MIT"
    }
  },
  {
    "slug": "codeai-learning-platform",
    "title": "智码 CodeAI 个性化编程学习平台",
    "category": "Web 与 AI 应用",
    "summary": "用对话了解编程基础，在网页里写代码、提交评测，再按结果调整算法学习路径。",
    "tags": [
      "FastAPI",
      "LangGraph",
      "React 18",
      "Monaco",
      "多智能体",
      "大模型"
    ],
    "url": "https://happyzouzou.com/projects/codeai-learning-platform/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "Monaco Editor",
      "url": "https://github.com/microsoft/monaco-editor",
      "role": "浏览器端代码编辑器组件，可作为编程学习平台的编辑器开发资源。",
      "license": "MIT"
    }
  },
  {
    "slug": "smart-learning-recommender",
    "title": "智能学习推荐系统",
    "category": "Web 与 AI 应用",
    "summary": "用初测找出薄弱知识点，推荐专项练习，再根据答题表现安排下一次复习。",
    "tags": [
      "Python",
      "Flask",
      "Jinja2",
      "知识点诊断",
      "加权推荐",
      "错题本"
    ],
    "url": "https://happyzouzou.com/projects/smart-learning-recommender/",
    "evidenceType": "screenshots",
    "demoUrl": null,
    "screenshotCount": 7,
    "videoSeconds": null,
    "resource": {
      "name": "Flask",
      "url": "https://github.com/pallets/flask",
      "role": "轻量 Python Web 框架，可用于推荐系统服务端开发。",
      "license": "BSD-3-Clause"
    }
  },
  {
    "slug": "sf-polarformer-fringe",
    "title": "SF-PolarFormer-MT 干涉条纹智能解析",
    "category": "视觉与图像",
    "summary": "结合图像和频谱信息定位干涉条纹中心、统计条纹数，让模型能在树莓派上运行。",
    "tags": [
      "Transformer",
      "多任务学习",
      "频域编码",
      "ONNX",
      "INT8 量化",
      "树莓派"
    ],
    "url": "https://happyzouzou.com/projects/sf-polarformer-fringe/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "ONNX",
      "url": "https://github.com/onnx/onnx",
      "role": "机器学习模型交换格式与工具，可用于模型导出和跨平台部署。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "remote-sensing-change-detection",
    "title": "遥感影像变化检测",
    "category": "视觉与图像",
    "summary": "比较同一区域两个时点的遥感图像，标出发生变化的区域，并在雷达影像上测试洪水变化识别。",
    "tags": [
      "变化检测",
      "遥感",
      "SAR",
      "全卷积网络",
      "PyTorch"
    ],
    "url": "https://happyzouzou.com/projects/remote-sensing-change-detection/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "PyTorch",
      "url": "https://github.com/pytorch/pytorch",
      "role": "深度学习框架，可用于遥感影像变化检测模型训练与推理。",
      "license": "BSD-style"
    }
  },
  {
    "slug": "bert-news-classification",
    "title": "BERT 新闻主题分类",
    "category": "文本与 NLP",
    "summary": "将英文新闻分成四类，分析错分样本后发现商业和科技报道最容易混淆。",
    "tags": [
      "BERT",
      "文本分类",
      "AG News",
      "PyTorch",
      "数据分析"
    ],
    "url": "https://happyzouzou.com/projects/bert-news-classification/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "BERT",
      "url": "https://github.com/google-research/bert",
      "role": "Google Research 发布的原始 BERT 代码与模型资源。仓库已归档，但许可证可用。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "finbert-sentiment",
    "title": "FinBERT 金融文本情绪分类",
    "category": "文本与 NLP",
    "summary": "比较两种模型识别金融文本情绪的表现，重点分析被漏掉的负面消息和容易误判的比较句。",
    "tags": [
      "FinBERT",
      "情感分析",
      "Financial PhraseBank",
      "Transformer",
      "EDA"
    ],
    "url": "https://happyzouzou.com/projects/finbert-sentiment/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "FinBERT",
      "url": "https://github.com/ProsusAI/finBERT",
      "role": "金融文本情绪分类模型与代码资源。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "macbert-movie-sentiment",
    "title": "MacBERT 电影短评情感分析系统",
    "category": "文本与 NLP",
    "summary": "用约 193 万条豆瓣短评训练和评估分类器，支持批量判断好评、中评和差评。",
    "tags": [
      "MacBERT",
      "Transformers",
      "PyTorch",
      "FastAPI",
      "Streamlit",
      "DMSC 数据集"
    ],
    "url": "https://happyzouzou.com/projects/macbert-movie-sentiment/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "MacBERT",
      "url": "https://github.com/ymcui/MacBERT",
      "role": "中文 MacBERT 预训练模型研究与代码资源。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "crossad-anomaly-detection",
    "title": "CrossAD 时序异常检测复现",
    "category": "预测与数据分析",
    "summary": "对四组时间序列逐点核对误报与漏报，比较发现一段异常和找全异常点的差别。",
    "tags": [
      "时序异常检测",
      "CrossAD",
      "PyTorch",
      "跨尺度重构",
      "GPU 训练"
    ],
    "url": "https://happyzouzou.com/projects/crossad-anomaly-detection/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "PyTorch",
      "url": "https://github.com/pytorch/pytorch",
      "role": "通用深度学习框架，可用于时序异常检测复现。未找到 CrossAD 对应可验证的上游代码仓库。",
      "license": "BSD-style"
    }
  },
  {
    "slug": "ovarian-cancer-biomarkers",
    "title": "卵巢癌血液生物标志物分析",
    "category": "预测与数据分析",
    "summary": "在公开科研数据上比较多种分类模型，分析哪些血液指标对分类影响较大。仅用于研究。",
    "tags": [
      "机器学习",
      "XGBoost",
      "CatBoost",
      "特征重要性",
      "科研绘图"
    ],
    "url": "https://happyzouzou.com/projects/ovarian-cancer-biomarkers/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "XGBoost",
      "url": "https://github.com/dmlc/xgboost",
      "role": "梯度提升树库，可用于生物标志物分类与特征分析。",
      "license": "Apache-2.0"
    }
  },
  {
    "slug": "circular-heatmap",
    "title": "环境相关性环形热图",
    "category": "预测与数据分析",
    "summary": "把相关程度相近的环境变量排在一起，用环形热图呈现分组和变量之间的关联。",
    "tags": [
      "R",
      "Python",
      "科研绘图",
      "相关性分析",
      "聚类"
    ],
    "url": "https://happyzouzou.com/projects/circular-heatmap/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "circlize",
      "url": "https://github.com/jokergoo/circlize",
      "role": "R 环形数据可视化包，包描述文件标明 MIT 许可。",
      "license": "MIT"
    }
  },
  {
    "slug": "brain-cognition-gnn",
    "title": "脑皮层特征预测认知评分",
    "category": "预测与数据分析",
    "summary": "利用三万多个脑皮层顶点的特征，比较不同模型对三项认知评分的预测表现。",
    "tags": [
      "GNN",
      "Transformer",
      "XGBoost",
      "稀疏图",
      "回归预测"
    ],
    "url": "https://happyzouzou.com/projects/brain-cognition-gnn/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "PyTorch Geometric",
      "url": "https://github.com/pyg-team/pytorch_geometric",
      "role": "基于 PyTorch 的图神经网络库，可用于脑网络图建模。",
      "license": "MIT"
    }
  },
  {
    "slug": "six-ai-experiments",
    "title": "六项 AI 实验合集",
    "category": "课程实验",
    "summary": "围绕图像、文本和时间序列完成六项实验，用评估图表对比模型的表现。",
    "tags": [
      "PyTorch",
      "ResNet / ViT / Swin",
      "目标检测",
      "语义分割",
      "GAN",
      "时序预测"
    ],
    "url": "https://happyzouzou.com/projects/six-ai-experiments/",
    "evidenceType": "article",
    "demoUrl": null,
    "screenshotCount": null,
    "videoSeconds": null,
    "resource": {
      "name": "Torchvision",
      "url": "https://github.com/pytorch/vision",
      "role": "PyTorch 视觉数据集、变换和模型资源，适用于 ResNet、ViT 等视觉实验。",
      "license": "BSD-3-Clause"
    }
  }
];
