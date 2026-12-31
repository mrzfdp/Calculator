using UnityEngine;

namespace Hinomori
{
    /// <summary>
    /// Player stamina resource. Regenerates over time, capped.
    /// Attacks/dodge spend it; blocking drains it while held.
    /// ORIGINAL prototype. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    public class PlayerStamina : MonoBehaviour
    {
        [SerializeField] private float maxStamina = 100f;
        [SerializeField] private float regenPerSecond = 18f;
        [SerializeField] private float regenDelay = 0.6f;   // delay after spending before regen resumes

        private float _current;
        private float _regenTimer;

        public float Current => _current;
        public float Max => maxStamina;
        public float Fraction => maxStamina > 0f ? _current / maxStamina : 0f;

        public float CurrentMoveSpeed => 5f + Fraction * 2f;   // move speed scales slightly with stamina

        private void Awake()
        {
            _current = maxStamina;
        }

        private void Update()
        {
            if (_regenTimer > 0f)
            {
                _regenTimer -= Time.deltaTime;
                return;
            }
            _current = Mathf.Min(_current + regenPerSecond * Time.deltaTime, maxStamina);
        }

        public bool CanAfford(float amount) => _current >= amount;

        public void Spend(float amount)
        {
            _current = Mathf.Max(0f, _current - amount);
            _regenTimer = regenDelay;
        }

        public void Drain(float amount)
        {
            _current = Mathf.Max(0f, _current - amount);
            _regenTimer = regenDelay;
        }

        /// <summary>Set directly (used by SaveSystem on load).</summary>
        public void Set(float value) => _current = Mathf.Clamp(value, 0f, maxStamina);
    }
}
