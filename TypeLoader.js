var TypeLoader=Function.extend(Object, function () {
	var _=this(TypeLoader);
	TypeLoader=_[TypeLoader];

	function TypeLoader() {
		_['base'].apply(this, arguments);
		_(this).m_versions=[];
	}

	TypeLoader.Default=new TypeLoader();

	_['protected'].GetVersion=function (name) {
		return (_(this).m_versions).findLast((entry) => (entry.Resource).GetName()===name);
	};

	_['protected'].GetResource=function (name) {
		let version=_(this).GetVersion(name);
		if (undefined!==version) {
			return version.Resource;
		}
		return ((Resource.Module).Default).GetInstance(name);
	};

	_['public'].Register=function (name, value) {
		(_(this).GetResource(name)).SetValue(value);
	};

	_['public'].GetDeclaration=function (name) {
		return (_(this).GetResource(name))?.GetValue();
	};

	_['public'].GetType=function (name) {
		let version=_(this).GetVersion(name);
		return undefined===version?(((Resource.Module).Default).GetInstance(name))?.GetValue():version.Declaration;
	};

	_['public'].GetNames=function () {
		return (this.GetModules()).map((resource) => resource.GetName());
	};

	_['public'].GetModules=function () {
		let versions=_(this).m_versions;
		let instances=((Resource.Module).Default).GetInstances();
		let first=Object.create(null);
		return instances.reverse().filter((resource) => {
			let name=resource.GetName();
			let version=versions.findLast((entry) => (entry.Resource).GetName()===name);
			if (undefined!==version) {
				if (resource!==version.Resource) {
					return false;
				}
				return true===resource.IsLoaded();
			}
			if ((true===first[name])||(false===resource.IsLoaded())) {
				return false;
			}
			first[name]=true;
			return true;
		}).reverse();
	};

	_['public'].GetSourceAsync=function (name) {
		return ((Resource.Module).Default).ReadAsync(_(this).GetResource(name));
	};

	_['public'].InitializeAsync=async function () {
		for (let names=['ExecuteScript', 'Upscale', 'DrawRectangle'], i=names.length; i-->0; ) {
			let name=names[i];
			await this.Install({name:name, url:Bundle.SourceUrl(`extensions/${name}.js`)});
		}
	};

	_['protected'].CreateResourceAsync=async function (args) {
		let x=undefined===args.source?args.url:new Blob([args.source], {type:'text/javascript'});
		let url=x instanceof Blob?URL.createObjectURL(x):x;
		try {
			return await (Resource.Module).CreateAsync(args.name, url);
		}
		finally {
			URL.revokeObjectURL(url);
		}
	};

	_['protected'].BindAsync=function (name) {
		let code=`var ${name}=(TypeLoader.Default).GetType(${JSON.stringify(name)});`;
		let url=URL.createObjectURL(new Blob([code], {type:'text/javascript'}));
		let script=document.createElement('script');
		return new Promise((resolve, reject) => {
			script.onload=() => resolve();
			script.onerror=() => reject(new Error(`Failed to bind type: ${name}`));
			script.src=url;
			(document.head??document.documentElement).appendChild(script);
		}).finally(() => {
			script.remove();
			URL.revokeObjectURL(url);
		});
	};

	_['public'].Install=async function (args) {
		let versions=_(this).m_versions;
		if (args instanceof Version) {
			((Resource.Module).Default).Register(args.Resource);
			versions.push(args);
			try {
				await _(this).BindAsync((args.Resource).GetName());
			}
			catch (error) {
				versions.pop();
				((Resource.Module).Default).Remove(args.Resource);
				throw error;
			}
			return args.Resource;
		}
		if ((args.name==='Resource')||(args.name==='TypeLoader')) {
			throw new Error(`Cannot replace startup type: ${args.name}`);
		}
		let resource=await _(this).CreateResourceAsync(args);
		versions.push(new Version(resource, resource.GetValue()));
		return resource;
	};

	_['public'].Revert=async function () {
		let version=(_(this).m_versions).pop();
		if (undefined===version) {
			return undefined;
		}
		((Resource.Module).Default).Remove(version.Resource);
		try {
			await _(this).BindAsync((version.Resource).GetName());
			return version;
		}
		catch (error) {
			(_(this).m_versions).push(version);
			((Resource.Module).Default).Register(version.Resource);
			throw error;
		}
	};

	_['protected'].m_versions=null;

	var Version=Function.extend(Object, function () {
		var _=this(Version);
		Version=_[Version];

		function Version(resource, declaration) {
			_['base'].apply(this, arguments);
			this.Resource=resource;
			this.Declaration=declaration;
		}

		_['public'].Resource=null;
		_['public'].Declaration=null;
	});
});
