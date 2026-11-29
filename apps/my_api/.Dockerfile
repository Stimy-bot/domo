# Run this build from the monorepo root:
# docker build -f apps/my_api/Dockerfile -t my-api .

FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src

# Copy project files relative to monorepo root
COPY ["apps/my_api/MyApi.csproj", "apps/my_api/"]
RUN dotnet restore "apps/my_api/MyApi.csproj"

# Copy entire monorepo so shared libraries / root files resolve correctly
COPY . .
WORKDIR "/src/apps/my_api"
RUN dotnet publish "MyApi.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS final
WORKDIR /app
EXPOSE 8080

COPY --from=build /app/publish .

ENV ASPNETCORE_URLS=http://0.0.0.0:8080
ENTRYPOINT ["dotnet", "MyApi.dll"]
