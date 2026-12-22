# Luna Onlayn Mağaza

Express əsaslı mağaza, şəxsi kabinet və admin panel.

## Vercel + Neon ilə yayımlamaq

1. **Neon** ([neon.tech](https://neon.tech)): layihə yaradın (region: Frankfurt `eu-central-1`) və **Pooled connection string**-i köçürün.
2. **Vercel**: *Add New → Project* → bu GitHub reposunu seçin. Framework və build parametrlərini dəyişməyin (`vercel.json`-dadır).
3. *Environment Variables* bölməsinə əlavə edin:

   | Ad | Dəyər |
   | --- | --- |
   | `DATABASE_URL` | Neon connection string |
   | `ADMIN_PASS` | güclü admin parolu (mütləqdir) |
   | `ADMIN_LOGIN` | istəyə bağlı, defolt `admin` |

4. *Deploy* edin. Cədvəllər və başlanğıc kataloq ilk sorğuda avtomatik yaranır.
5. *Settings → Functions → Function Region* bölməsində Neon ilə eyni regionu (Frankfurt, `fra1`) seçin ki, sayt sürətli işləsin.

Bütün məlumatlar (məhsullar, istifadəçilər, sifarişlər, sessiyalar və yüklənən şəkillər) Neon bazasında saxlanılır.

## Lokal işə salmaq

```bash
npm install
npm start
```

`DATABASE_URL` təyin edilməyibsə, məlumatlar `data/db.json` faylında saxlanılır (yoxdursa `data/seed.json`-dan yaradılır).
