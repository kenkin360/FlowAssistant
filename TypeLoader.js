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
		if ((name==='Resource')||(name==='TypeLoader')) {
			return ((Resource.Module).Default).GetInstance(name);
		}
		return undefined;
	};

	_['public'].Register=function (name, value) {
		(_(this).GetResource(name)).SetValue(value);
	};

	_['public'].GetDeclaration=function (name) {
		return (_(this).GetResource(name))?.GetValue();
	};

	_['public'].GetType=function (name) {
		return (_(this).GetVersion(name))?.Declaration;
	};

	_['public'].GetNames=function () {
		return (this.GetModules()).map((resource) => resource.GetName());
	};

	_['public'].GetModules=function () {
		let versions=_(this).m_versions;
		return (((Resource.Module).Default).GetInstances()).filter((resource) => {
			if (false===resource.IsLoaded()) {
				return false;
			}
			let name=resource.GetName();
			if ((name==='Resource')||(name==='TypeLoader')) {
				return true;
			}
			return resource===versions.findLast((entry) => (entry.Resource).GetName()===name)?.Resource;
		});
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
			versions.push(args);
			try {
				await _(this).BindAsync((args.Resource).GetName());
			}
			catch (error) {
				versions.pop();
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
		try {
			await _(this).BindAsync((version.Resource).GetName());
			return version;
		}
		catch (error) {
			(_(this).m_versions).push(version);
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
