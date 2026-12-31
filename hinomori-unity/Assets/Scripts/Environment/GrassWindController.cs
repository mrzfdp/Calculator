using UnityEngine;

namespace Hinomori
{
    /// <summary>
    /// Wind-reactive grass. Drives a global wind direction (cosmetic, diegetic
    /// guidance) and bends grass blades toward the wind + toward the player's
    /// movement. Uses GPU instancing (via MeshRenderer.enableInstancing) for
    /// performance; avoids SSBO-dependent systems on mobile.
    ///
    /// ORIGINAL prototype. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    public class GrassWindController : MonoBehaviour
    {
        [Header("Wind")]
        [SerializeField] private float windStrength = 0.5f;
        [SerializeField] private float windSpeed = 0.3f;
        [SerializeField] private AnimationCurve windCurve = AnimationCurve.EaseInOut(0f, 0f, 1f, 1f);

        [Header("Grass")]
        [SerializeField] private GrassBlade[] grassBlades;
        [SerializeField] private Transform player;
        [SerializeField] private float playerInfluenceRadius = 4f;
        [SerializeField] private float playerInfluenceStrength = 1.2f;

        private Vector3 _windDir = new Vector3(1f, 0f, 0.3f).normalized;
        private float _windPhase;

        private void Awake()
        {
            if (player == null) player = GameObject.FindGameObjectWithTag("Player")?.transform;
            if (grassBlades == null || grassBlades.Length == 0)
            {
                var all = FindObjectsOfType<GrassBlade>();
                grassBlades = all;
            }
        }

        private void Update()
        {
            _windPhase += Time.deltaTime * windSpeed;
            Vector3 wind = _windDir * windStrength * windCurve.Evaluate((Mathf.Sin(_windPhase * 0.7f) + 1f) * 0.5f);

            for (int i = 0; i < grassBlades.Length; i++)
            {
                var blade = grassBlades[i];
                if (blade == null) continue;

                // Player influence
                Vector3 influence = Vector3.zero;
                if (player != null)
                {
                    float d = Vector3.Distance(blade.transform.position, player.position);
                    if (d < playerInfluenceRadius)
                    {
                        float t = 1f - d / playerInfluenceRadius;
                        Vector3 toPlayer = (player.position - blade.transform.position).normalized;
                        toPlayer.y = 0f;
                        influence = toPlayer * playerInfluenceStrength * t;
                    }
                }

                blade.UpdateBend(wind + influence, Time.deltaTime);
            }
        }

        /// <summary>Set the global wind direction (used for diegetic guidance / events).</summary>
        public void SetWindDirection(Vector3 dir)
        {
            dir.y = 0f;
            if (dir.magnitude > 0.01f) _windDir = dir.normalized;
        }
    }
}

/// <summary>
/// Single grass blade that bends toward the wind + local influence.
/// Writes to vertex positions of its Mesh; use enableInstancing for GPU instancing.
/// ORIGINAL prototype.
/// </summary>
public class GrassBlade : MonoBehaviour
{
    [SerializeField] private Mesh mesh;
    [SerializeField] private float bendStrength = 0.3f;
    [SerializeField] private float bendLerp = 8f;

    private Vector3[] _baseVertices;
    private Vector3[] _currentVertices;
    private Vector3 _currentBend;

    private void Awake()
    {
        if (mesh == null)
        {
            var mf = GetComponent<MeshFilter>();
            mesh = mf != null ? mf.sharedMesh : null;
        }
        if (mesh != null)
        {
            _baseVertices = mesh.vertices;
            _currentVertices = mesh.vertices;
            // Enable GPU instancing if the material supports it
            var mr = GetComponent<MeshRenderer>();
            if (mr != null) mr.enableInstancing = true;
        }
    }

    public void UpdateBend(Vector3 bendDir, float dt)
    {
        _currentBend = Vector3.Lerp(_currentBend, bendDir.normalized * bendStrength, Mathf.Clamp(dt * bendLerp, 0f, 1f));
        ApplyBend();
    }

    private void ApplyBend()
    {
        if (mesh == null || _baseVertices == null || _currentVertices == null) return;

        for (int i = 0; i < _baseVertices.Length; i++)
        {
            // Bend more toward the tip (higher y)
            float heightFactor = Mathf.Clamp01(_baseVertices[i].y * 0.5f);
            _currentVertices[i] = _baseVertices[i] + _currentBend * heightFactor;
        }
        mesh.vertices = _currentVertices;
        var mf = GetComponent<MeshFilter>();
        if (mf != null)
        {
            mf.mesh = mesh;
            mesh.RecalculateNormals();
            mesh.RecalculateBounds();
        }
    }
}
