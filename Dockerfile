FROM python:3.11-slim

WORKDIR /app

# فقط پایتون؛ وابستگی اختیاری pypdf برای خواندن PDF
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# پورت پنل مدیریت و وب‌هوک
EXPOSE 8080

CMD ["python", "run.py", "--polling"]
