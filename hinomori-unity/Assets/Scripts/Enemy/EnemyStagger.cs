using UnityEngine;

namespace Hinomori
{
    /// <summary>
    /// Enemy stagger tracker. Accumulates stagger damage from well-timed hits;
    /// reaching the threshold staggers the enemy (opens a damage/finisher window).
    /// ORIGINAL prototype. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    public class EnemyStagger : MonoBehaviour
    {
        [SerializeField] private float staggerThreshold = 60f;
        [SerializeField] private float staggerDuration = 1.1f;

        private float _progress;
        private bool _isStaggered;
        private float _timer;
        private EnemyAI _ai;

        public bool IsStaggered => _isStaggered;
        public float Progress => staggerThreshold > 0f ? Mathf.Clamp01(_progress / staggerThreshold) : 0f;

        private void Awake()
        {
            _ai = GetComponent<EnemyAI>();
        }

        private void Update()
        {
            if (_isStaggered)
            {
                _timer -= Time.deltaTime;
                if (_timer <= 0f)
                {
                    _isStaggered = false;
                    _progress = 0f;
                    _ai?.OnStaggerEnd();
                }
            }
        }

        public bool AddStaggerDamage(float amount)
        {
            if (_isStaggered) return false;
            _progress += amount;
            if (_progress >= staggerThreshold)
            {
                _isStaggered = true;
                _timer = staggerDuration;
                _ai?.OnStaggered();
                return true;
            }
            return false;
        }

        public void Reset() => _progress = 0f;
    }
}
