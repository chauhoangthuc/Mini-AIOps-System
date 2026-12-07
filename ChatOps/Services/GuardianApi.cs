using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using ChatOps.Model;

namespace ChatOps.Services;

/// <summary>Adapter for the proposed /api/v1 contract. A new instance owns each sign-in session.</summary>
public sealed class GuardianApi : IDisposable
{
    private static readonly JsonSerializerOptions DeviceJson = new(JsonSerializerDefaults.Web)
    {
        RespectRequiredConstructorParameters = true,
        RespectNullableAnnotations = true
    };

    private readonly HttpClient client = new(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false })
        { Timeout = TimeSpan.FromSeconds(20) };
    private readonly CancellationTokenSource lifetime = new();
    private readonly string? fixtureMode = Environment.GetEnvironmentVariable("CHATOPS_DEVICE_FIXTURE");
    public event Action? SessionExpired;
    public Session? Session { get; private set; }
    public bool Configured => client.BaseAddress != null;
    public bool DeviceFixture => fixtureMode is "1" or "pagination";
    public bool CanReadDevices => DeviceFixture || Session != null;
    public GuardianApi()
    {
        if (DeviceFixture) return;
        var url = Environment.GetEnvironmentVariable("CHATOPS_API_BASE_URL");
        if (Uri.TryCreate(url?.TrimEnd('/') + "/", UriKind.Absolute, out var uri)
            && (uri.Scheme == "https" || uri.Scheme == "http" && uri.IsLoopback))
            client.BaseAddress = uri;
    }
    public static string Id(string id) => Uri.EscapeDataString(id);
    private async Task<HttpResponseMessage> Send(HttpMethod method, string path, object? body = null,
        string? key = null, CancellationToken cancellationToken = default)
    {
        if (!Configured) throw new InvalidOperationException("Chưa cấu hình CHATOPS_API_BASE_URL.");
        using var request = new HttpRequestMessage(method, path);
        if (body != null) request.Content = JsonContent.Create(body);
        if (key != null) request.Headers.Add("Idempotency-Key", key);
        using var requestLifetime = CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token, cancellationToken);
        var response = await client.SendAsync(request, requestLifetime.Token);
        if (requestLifetime.IsCancellationRequested)
        {
            response.Dispose();
            requestLifetime.Token.ThrowIfCancellationRequested();
        }
        if (response.IsSuccessStatusCode) return response;
        var status = response.StatusCode;
        response.Dispose();
        if (status == HttpStatusCode.Unauthorized && Session != null) SessionExpired?.Invoke();
        throw new HttpRequestException(status switch {
            HttpStatusCode.Unauthorized => "Thông tin đăng nhập không hợp lệ hoặc phiên đã hết hạn.",
            HttpStatusCode.Forbidden => "Bạn không có quyền thực hiện thao tác này.",
            HttpStatusCode.Conflict => "Dữ liệu đã được người khác cập nhật.",
            HttpStatusCode.Gone => "Yêu cầu hoặc bằng chứng đã hết hạn.",
            HttpStatusCode.NotFound => "Không tìm thấy dữ liệu.",
            HttpStatusCode.ServiceUnavailable => "Máy chủ tạm thời không khả dụng (503). Hãy tải lại.",
            _ => $"Máy chủ trả về HTTP {(int)status}."
        }, null, status);
    }
    public async Task<T> Get<T>(string path, CancellationToken cancellationToken = default)
    {
        using var r = await Send(HttpMethod.Get, path, cancellationToken: cancellationToken);
        return await r.Content.ReadFromJsonAsync<T>(cancellationToken: cancellationToken)
            ?? throw new FormatException("Phản hồi rỗng.");
    }

    public async Task<Page<Device>> GetDevices(string query, int page, bool onlineOnly, CancellationToken cancellationToken)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(page, 1);
        if (DeviceFixture)
        {
            await Task.Delay(150, cancellationToken);
            return DeviceFixtures.List(query, page, onlineOnly, fixtureMode == "pagination");
        }

        var route = $"devices?q={Id(query)}&page={page}" + (onlineOnly ? "&online=true" : "");
        using var response = await Send(HttpMethod.Get, route, cancellationToken: cancellationToken);
        var result = await response.Content.ReadFromJsonAsync<Page<Device>>(DeviceJson, cancellationToken);
        if (result?.Items is null || result.Items.Any(device => device is null))
            throw new FormatException("Phản hồi thiếu danh sách hoặc thông tin thiết bị.");
        return result;
    }

    public async Task<DeviceDetail?> GetDeviceDetail(Device row)
    {
        // The Platform foundation serves only the Device list. The draft detail payload is local fixture data.
        if (!DeviceFixture) return null;
        await Task.Delay(150, lifetime.Token);
        return DeviceFixtures.Detail(row);
    }

    internal static string DeviceReadError(Exception error) => error switch
    {
        OperationCanceledException => "Yêu cầu quá thời gian. Hãy tải lại.",
        HttpRequestException { StatusCode: not null } response => response.Message,
        HttpRequestException => "Không thể kết nối máy chủ. Hãy tải lại.",
        _ => "Không thể đọc dữ liệu thiết bị. Hãy tải lại."
    };
    public async Task Login(string username, string password)
    {
        using var r = await Send(HttpMethod.Post, "sessions", new { username, password });
        var session = await r.Content.ReadFromJsonAsync<Session>();
        if (session == null || string.IsNullOrWhiteSpace(session.AccessToken))
            throw new FormatException("Phản hồi đăng nhập thiếu accessToken.");
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.AccessToken);
        Session = session;
    }
    public async Task Write(HttpMethod method, string path, object? body = null, string? key = null)
    {
        using var response = await Send(method, path, body, key);
    }
    public void Dispose() { lifetime.Cancel(); client.Dispose(); lifetime.Dispose(); Session = null; }
}

// Synthetic WPF data based on Platform draft 75628d07, with explicit freshness cases for Product S-03.
internal static class DeviceFixtures
{
    private static readonly DateTimeOffset AsOf = new(2026, 12, 3, 7, 0, 0, TimeSpan.Zero);
    private static readonly Device[] Devices =
    [
        new("demo-01", "LAB-DEMO-01", "192.0.2.10", true, 23, 42, AsOf, "inc-demo-01", [])
            { FixtureFreshness = SampleFreshness.Fresh },
        new("demo-02", "LAB-DEMO-02", "192.0.2.11", false, null, null, null, null, []),
        new("demo-03", "LAB-DEMO-03", "192.0.2.12", true, 23, 42, AsOf.AddMinutes(-30), null, [])
            { FixtureFreshness = SampleFreshness.Stale }
    ];

    private static readonly Device[] PaginationDevices = Devices.Concat(
        Enumerable.Range(4, 24).Select(number => new Device($"demo-{number:00}", $"LAB-DEMO-{number:00}",
            $"192.0.2.{number + 9}", false, 0, 34, AsOf.AddHours(-1), null, [])
            { FixtureFreshness = SampleFreshness.Stale })).ToArray();

    internal static Page<Device> List(string query, int page, bool onlineOnly, bool pagination)
    {
        const int pageSize = 25;
        var devices = (pagination ? PaginationDevices : Devices).Where(device =>
            (!onlineOnly || device.Online) && (device.PcName.Contains(query, StringComparison.OrdinalIgnoreCase)
                || device.Ip.Contains(query, StringComparison.OrdinalIgnoreCase))).ToArray();
        if (page > (devices.Length + pageSize - 1) / pageSize) return new([], false);
        var offset = (page - 1) * pageSize;
        return new(devices.Skip(offset).Take(pageSize).ToArray(), devices.Length > offset + pageSize);
    }

    internal static DeviceDetail? Detail(Device row) => row.DeviceId == "demo-01"
        ? new(row, AsOf, 51, "unhealthy", [new(AsOf, 23)], [new(AsOf, 42)], [new(AsOf, 51)], [])
        : null;
}
