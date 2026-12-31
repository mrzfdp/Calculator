using UnityEngine;

namespace Hinomori
{
    /// <summary>
    /// Generic stagger tracker. Accumulates "stagger damage" from well-timed hits;
    /// when the threshold is reached, the target is staggered for a window and
    /// the counter resets. Used by both player and enemies.
    ///
    /// ORIGINAL prototype. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    [RequireComponent(typeof(PlayerCombat))]
    public class StaggerSystem : MonoBehaviour
    {
        [SerializeField] private float staggerThreshold = 60f;
        [SerializeField] private float staggerDuration = 1.1f;

        private float _staggerProgress;
        private bool _isStaggered;
        private float _staggerTimer;
        private PlayerCombat _combat;

        public bool IsStaggered => _isStaggered;
        public float StaggerProgress => staggerThreshold > 0f ? Mathf.Clamp01(_staggerProgress / staggerThreshold) : 0f;

        private void Awake()
        {
            _combat = GetComponent<PlayerCombat>();
        }

        private void Update()
        {
            if (_isStaggered)
            {
                _staggerTimer -= Time.deltaTime;
                if (_staggerTimer <= 0f)
                {
                    _isStaggered = false;
                    _staggerProgress = 0f;
                    _combat?.ForceStagger(0f); // release
                }
            }
        }

        /// <summary>
        /// Add stagger damage. Returns true if this hit triggered a stagger.
        /// </summary>
        public bool AddStaggerDamage(float amount, float staggerMultiplier = 1f)
        {
            if (_isStaggered) return false;
            _staggerProgress += amount * staggerMultiplier;
            if (_staggerProgress >= staggerThreshold)
            {
                _isStaggered = true;
                _staggerTimer = staggerDuration;
                _combat?.ForceStagger(staggerDuration);
                return true;
            }
            return false;
        }

        /// <summary>Reset progress without staggering (e.g. on stamina depletion).</summary>
        public void ResetProgress() => _staggerProgress = 0f;
    }
}
