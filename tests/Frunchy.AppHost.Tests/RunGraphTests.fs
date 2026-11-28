/// What `runGraph` declares for `aspire run`. The model is built only (no Docker, no real secret), which also proves
/// the graph builds under the pinned Aspire version.
module RunGraphTests

open System.Linq
open Aspire.Hosting
open Aspire.Hosting.ApplicationModel
open Xunit
open PublishModel

let private buildRun (overrides: (string * string) list) =
    let builder = runBuilder overrides
    Frunchy.AppHost.runGraph builder repoRoot
    builder

let private names (builder: IDistributedApplicationBuilder) =
    builder.Resources |> Seq.map (fun r -> r.Name) |> Set.ofSeq

[<Fact>]
let ``the run graph builds with Umbral on and no Umbral credentials`` () =
    let builder = buildRun []
    let all = names builder

    for name in [ "pg"; "frunchydb"; "megafono-db"; "megafono"; "gateway"; "frunchy"; "umbral" ] do
        Assert.Contains(name, all)

    // The optional Umbral parameters are left out when unset, and the generated ones plus the domain are declared
    let parameters = parameterNames builder
    Assert.DoesNotContain("umbral-client-id", parameters)
    Assert.DoesNotContain("umbral-client-secret", parameters)

    for name in [ "megafono-token"; "megafono-webhook-secret"; "megafono-master-key"; "domain" ] do
        Assert.Contains(name, parameters)

[<Fact>]
let ``the run graph wires Umbral into Frunchy once both credentials are set`` () =
    let builder =
        buildRun [ "Parameters:umbral-client-id", "fake-id"; "Parameters:umbral-client-secret", "fake-secret" ]

    let parameters = parameterNames builder
    Assert.Contains("umbral-client-id", parameters)
    Assert.Contains("umbral-client-secret", parameters)

    let env = envOf builder "frunchy"
    Assert.Equal(Param "umbral-client-id", env["Frunchy__Auth__Providers__Umbral__ClientId"])

[<Fact>]
let ``the run graph has no domain value of its own: frunchy.test is the fallback`` () =
    let builder = buildRun []
    let domain = builder.Resources.OfType<ParameterResource>() |> Seq.find (fun p -> p.Name = "domain")
    Assert.Equal("frunchy.test", domain.GetValueAsync(System.Threading.CancellationToken.None).AsTask().Result)

[<Fact>]
let ``the run graph without Umbral declares none of it`` () =
    let builder = buildRun [ "Umbral:Enabled", "false" ]
    Assert.DoesNotContain("umbral", names builder)

[<Fact>]
let ``the run graph refuses a missing master key and latest`` () =
    Assert.ThrowsAny<exn>(fun () -> buildRun [ "Parameters:megafono-master-key", "" ] |> ignore) |> ignore
    let error = Assert.ThrowsAny<exn>(fun () -> buildRun [ "Megafono:ImageTag", "latest" ] |> ignore)
    Assert.Contains("Megafono:ImageTag", error.Message)
