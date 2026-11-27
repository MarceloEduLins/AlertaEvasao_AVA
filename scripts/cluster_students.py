import json
import sys
from collections import Counter

import numpy as np
import sklearn
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import silhouette_samples, silhouette_score
from sklearn.preprocessing import StandardScaler

# Garante UTF-8 na conversa com o Node também quando o script é chamado direto no Windows.
for _stream in (sys.stdin, sys.stdout):
    try:
        _stream.reconfigure(encoding="utf-8")
    except (AttributeError, ValueError):
        pass

FEATURES = [
    "avgAttendance",
    "avgGrade",
    "avgInactiveDays",
    "pendingActivities",
    "avgExamGrade",
    "avgProjectGrade",
]

FEATURE_LABELS = {
    "avgAttendance": "Presença",
    "avgGrade": "Média acadêmica",
    "avgInactiveDays": "Dias sem AVA",
    "pendingActivities": "Pendências",
    "avgExamGrade": "Provas",
    "avgProjectGrade": "Projetos",
}


def health():
    print(json.dumps({
        "ok": True,
        "python": sys.version.split()[0],
        "numpy": np.__version__,
        "scikitLearn": sklearn.__version__,
        "algorithm": "K-Means + PCA",
    }, ensure_ascii=False))


def profile_name(center):
    attendance, grade, inactive, pending, exam, project = center

    issues = []
    if attendance < 80:
        issues.append((100 - attendance, "Risco por frequência"))
    if inactive >= 8 or pending >= 5:
        issues.append((inactive + pending * 1.5, "Desengajamento no AVA"))
    if exam < 7 and exam + 0.6 < project:
        issues.append(((7 - exam) * 5, "Dificuldade em provas"))
    if project < 7 and project + 0.6 < exam:
        issues.append(((7 - project) * 5, "Dificuldade em projetos"))
    if grade < 7 and abs(exam - project) <= 0.6:
        issues.append(((7 - grade) * 5, "Dificuldade acadêmica geral"))

    if not issues:
        return "Perfil estável"
    return max(issues, key=lambda item: item[0])[1]


def profile_signals(center):
    attendance, grade, inactive, pending, exam, project = center
    signals = []
    if attendance < 80:
        signals.append(f"presença média {attendance:.1f}%")
    if inactive >= 8:
        signals.append(f"{inactive:.1f} dias médios sem AVA")
    if pending >= 4:
        signals.append(f"{pending:.1f} pendências médias")
    if exam < 7:
        signals.append(f"média em provas {exam:.1f}")
    if project < 7:
        signals.append(f"média em projetos {project:.1f}")
    if grade < 7:
        signals.append(f"média acadêmica {grade:.1f}")
    return signals[:4] or ["indicadores dentro da faixa esperada"]


def pca_projection(scaled, labels, rows, centers_scaled):
    """Projeção 2D (apenas visual), centróides projetados, variância explicada e cargas."""
    if len(rows) < 2:
        point = [{"studentId": rows[0]["studentId"], "name": rows[0]["name"], "clusterId": int(labels[0]), "x": 0.0, "y": 0.0}] if rows else []
        return point, [], {"explainedVariance": [], "loadings": []}

    # PCA não participa do agrupamento: serve apenas para projetar as seis
    # dimensões em duas coordenadas e permitir visualizar os clusters.
    n_components = 2 if scaled.shape[1] >= 2 and len(rows) >= 2 else 1
    pca = PCA(n_components=n_components, random_state=42)
    coords = pca.fit_transform(scaled)
    centers = pca.transform(centers_scaled)
    if n_components == 1:
        coords = np.column_stack([coords[:, 0], np.zeros(len(rows))])
        centers = np.column_stack([centers[:, 0], np.zeros(len(centers))])

    points = [
        {
            "studentId": row["studentId"],
            "name": row["name"],
            "clusterId": int(labels[index]),
            "x": round(float(coords[index, 0]), 4),
            "y": round(float(coords[index, 1]), 4),
        }
        for index, row in enumerate(rows)
    ]
    centroid_points = [{"clusterId": i, "x": round(float(c[0]), 4), "y": round(float(c[1]), 4)} for i, c in enumerate(centers)]
    info = {
        "explainedVariance": [round(float(v), 4) for v in pca.explained_variance_ratio_],
        "loadings": [
            {"feature": feature, "label": FEATURE_LABELS[feature], "pc1": round(float(pca.components_[0][i]), 4),
             "pc2": round(float(pca.components_[1][i]), 4) if n_components > 1 else 0.0}
            for i, feature in enumerate(FEATURES)
        ],
    }
    return points, centroid_points, info


def k_search(scaled, max_k=8):
    """Inércia (cotovelo) e silhouette para vários k: ajuda a justificar o k escolhido."""
    results = []
    upper = min(max_k, len(scaled) - 1)
    for k in range(2, upper + 1):
        model = KMeans(n_clusters=k, random_state=42, n_init=10)
        labels = model.fit_predict(scaled)
        distinct = len(set(int(x) for x in labels))
        sil = float(silhouette_score(scaled, labels)) if 1 < distinct < len(scaled) else None
        results.append({"k": k, "inertia": round(float(model.inertia_), 3), "silhouette": None if sil is None else round(sil, 4)})
    return results


def json_safe(value):
    """NaN/infinito não existem em JSON: viram null (ex.: variância zero no 1º dia do semestre)."""
    if isinstance(value, dict):
        return {k: json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [json_safe(v) for v in value]
    if isinstance(value, (float, np.floating)):
        return float(value) if np.isfinite(value) else None
    if isinstance(value, np.integer):
        return int(value)
    return value


def main():
    if "--health" in sys.argv:
        health()
        return

    rows = json.load(sys.stdin)
    if not rows:
        print(json.dumps({
            "clusters": [],
            "projection": [],
            "model": {"algorithm": "K-Means", "k": 0, "sampleSize": 0},
        }, ensure_ascii=False))
        return

    matrix = np.array([[float(row.get(feature, 0) or 0) for feature in FEATURES] for row in rows], dtype=float)
    unique_count = len(np.unique(matrix, axis=0))
    k = min(5, max(1, unique_count), len(rows))

    scaler = StandardScaler()
    scaled = scaler.fit_transform(matrix)

    if k == 1:
        labels = np.zeros(len(rows), dtype=int)
        centers_scaled = np.array([scaled.mean(axis=0)])
    else:
        model = KMeans(n_clusters=k, random_state=42, n_init=20)
        labels = model.fit_predict(scaled)
        centers_scaled = model.cluster_centers_

    centers_raw = scaler.inverse_transform(centers_scaled)
    silhouette = None
    sample_silhouette = [None] * len(rows)
    if 1 < k < len(rows) and len(set(int(x) for x in labels)) > 1:
        silhouette = float(silhouette_score(scaled, labels))
        sample_silhouette = [round(float(v), 4) for v in silhouette_samples(scaled, labels)]

    clusters = []
    used_names = Counter()
    for cluster_id in range(k):
        members = [rows[i] for i, label in enumerate(labels) if int(label) == cluster_id]
        center = centers_raw[cluster_id]
        base_name = profile_name(center)
        used_names[base_name] += 1
        name = base_name if used_names[base_name] == 1 else f"{base_name} {used_names[base_name]}"
        member_idx = [i for i, label in enumerate(labels) if int(label) == cluster_id]
        clusters.append({
            "id": int(cluster_id),
            "centerZ": {feature: round(float(centers_scaled[cluster_id][i]), 3) for i, feature in enumerate(FEATURES)},
            "silhouette": None if silhouette is None else round(float(np.mean([sample_silhouette[i] for i in member_idx])), 4),
            "name": name,
            "size": len(members),
            "members": [{"studentId": m["studentId"], "name": m["name"]} for m in members],
            "center": {feature: round(float(center[i]), 2) for i, feature in enumerate(FEATURES)},
            "signals": profile_signals(center),
        })

    projection, centroids, pca_info = pca_projection(scaled, labels, rows, centers_scaled)
    result = {
        "model": {
            "algorithm": "K-Means",
            "visualization": "PCA 2D",
            "k": k,
            "sampleSize": len(rows),
            "features": FEATURES,
            "featureLabels": FEATURE_LABELS,
            "silhouetteScore": None if silhouette is None else round(silhouette, 4),
            "randomState": 42,
            "nInit": 20,
            "referenceGrade": 7.0,
            "note": "Agrupamento exploratório não supervisionado. Os nomes dos perfis são interpretações dos centróides, não rótulos treinados. A projeção PCA é apenas visual.",
        },
        "projection": projection,
        "centroids": centroids,
        "pca": pca_info,
        "kSearch": k_search(scaled) if len(rows) >= 4 else [],
        "silhouetteSamples": [
            {"studentId": row["studentId"], "name": row["name"], "clusterId": int(labels[i]), "value": sample_silhouette[i]}
            for i, row in enumerate(rows)
        ],
        "featureStats": {
            feature: {
                "mean": round(float(matrix[:, i].mean()), 3),
                "std": round(float(matrix[:, i].std()), 3),
                "min": round(float(matrix[:, i].min()), 3),
                "max": round(float(matrix[:, i].max()), 3),
            }
            for i, feature in enumerate(FEATURES)
        },
        "clusters": sorted(clusters, key=lambda c: c["size"], reverse=True),
    }
    print(json.dumps(json_safe(result), ensure_ascii=False, allow_nan=False))


if __name__ == "__main__":
    main()
