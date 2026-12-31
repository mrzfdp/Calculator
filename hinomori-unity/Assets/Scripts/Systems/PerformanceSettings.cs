using UnityEngine;
using UnityEngine.Rendering;

namespace Hinomori
{
    /// <summary>
    /// Mobile performance settings: quality level (Low/Medium/High), frame pacing,
    /// and thermal-aware frame cap. Applies settings at runtime and persists the
    /// chosen level. ORIGINAL prototype. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    public class PerformanceSettings : MonoBehaviour
    {
        public enum QualityLevel { Low = 0, Medium = 1, High = 2 }

        [SerializeField] private QualityLevel initialQuality = QualityLevel.Medium;
        [SerializeField] private int targetFrameRateLow = 30;
        [SerializeField] private int targetFrameRateMedium = 45;
        [SerializeField] private int targetFrameRateHigh = 60;
        [SerializeField] private float thermalThrottleThresholdC = 42f;   // soft cap
        [SerializeField] private float thermalThrottleReduce = 0.5f;     // reduce target FPS by this fraction

        private QualityLevel _current;

        public QualityLevel Current => _current;

        private void Awake()
        {
            _current = (QualityLevel)PlayerPrefs.GetInt("hinomori_quality", (int)initialQuality);
            ApplyQuality(_current);
        }

        /// <summary>Apply the chosen quality level.</summary>
        public void ApplyQuality(QualityLevel level)
        {
            _current = level;
            PlayerPrefs.SetInt("hinomori_quality", (int)level);

            switch (level)
            {
                case QualityLevel.Low:
                    ApplyLow();
                    break;
                case QualityLevel.Medium:
                    ApplyMedium();
                    break;
                case QualityLevel.High:
                    ApplyHigh();
                    break;
            }
        }

        private void ApplyLow()
        {
            QualitySettings.SetQualityLevel(0);
            Application.targetFrameRate = targetFrameRateLow;
            Shader.globalMaximumLOD = 200;
            // Disable real-time shadows globally
            QualitySettings.shadows = ShadowQuality.Disable;
            QualitySettings.shadowDistance = 0f;
        }

        private void ApplyMedium()
        {
            QualitySettings.SetQualityLevel(1);
            Application.targetFrameRate = targetFrameRateMedium;
            Shader.globalMaximumLOD = 300;
            QualitySettings.shadows = ShadowQuality.HardOnly;
            QualitySettings.shadowDistance = 20f;
        }

        private void ApplyHigh()
        {
            QualitySettings.SetQualityLevel(2);
            Application.targetFrameRate = targetFrameRateHigh;
            Shader.globalMaximumLOD = 400;
            QualitySettings.shadows = ShadowQuality.All;
            QualitySettings.shadowDistance = 50f;
        }

        /// <summary>
        /// Thermal-aware soft cap: if device is hot, reduce target frame rate to
        /// avoid throttling/instability. Call from an Update loop.
        /// </summary>
        public void CheckThermal()
        {
#if UNITY_ANDROID
            if (SystemInfo.thermalStatus == ThermalStatus.High ||
                SystemInfo.thermalStatus == ThermalStatus.Throttling)
            {
                Application.targetFrameRate = Mathf.Max(targetFrameRateLow,
                    (int)(_current == QualityLevel.High ? targetFrameRateHigh :
                    _current == QualityLevel.Medium ? targetFrameRateMedium : targetFrameRateLow) *
                    (1f - thermalThrottleReduce));
            }
            else
            {
                Application.targetFrameRate = _current == QualityLevel.High ? targetFrameRateHigh :
                    _current == QualityLevel.Medium ? targetFrameRateMedium : targetFrameRateLow;
            }
#endif
        }

        private void Update() => CheckThermal();
    }
}
